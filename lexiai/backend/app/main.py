import os
import time
import logging
import tempfile
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, BackgroundTasks, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import text
from supabase import create_client, Client
from pypdf import PdfReader
from dotenv import load_dotenv

from app.routers import auth, documents, chat, cases, risk, comparison
from app.db.session import engine, SessionLocal, ensure_schema
# Import all models before ensure_schema() so SQLAlchemy registers their tables
from app.models.user import User, PasswordResetToken  # noqa: F401
from app.models.document import Document
from app.models.analysis import DocumentAnalysis
from app.models.chat import ChatSession, ChatMessage
from app.models.corpus import PublicCorpusDocument
from app.core.config import settings
from app.services.dataset_ingestion import seed_public_corpus_from_bundle

# Load environment variables
load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)

# Create tables and apply additive columns for local dev and fresh production DBs
ensure_schema()


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.ENVIRONMENT.lower() == "production" and settings.SECRET_KEY == "supersecretkey12345":
        logger.warning("Default SECRET_KEY detected in production; configure a strong SECRET_KEY env var.")
    if settings.ENVIRONMENT.lower() == "production" and settings.DATABASE_URL.startswith("sqlite"):
        logger.error(
            "Production is using SQLite. Render's filesystem is ephemeral, so accounts and documents "
            "will disappear on restart. Set DATABASE_URL to a PostgreSQL connection string."
        )
    db = SessionLocal()
    try:
        seed_public_corpus_from_bundle(db)
    except Exception as e:
        logger.warning(f"Startup corpus seed check failed: {e}")
    finally:
        db.close()
    yield


app = FastAPI(title="LEXIAI Backend API", lifespan=lifespan)

# Lightweight in-memory sliding-window rate limiter to protect AI & auth endpoints
_RATE_WINDOW_SEC = 60.0
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    path = request.url.path
    client_host = request.client.host if request.client else "unknown"
    if settings.ENVIRONMENT.lower() == "production":
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            client_host = forwarded.split(",")[0].strip() or client_host
    is_protected = path in (
        "/api/v1/chat/query",
        "/api/v1/auth/login",
        "/api/v1/auth/signup",
        "/api/v1/auth/forgot-password",
        "/api/v1/auth/reset-password",
    ) or (
        path.startswith("/api/v1/documents/") and path.endswith("/analyze")
    )
    if client_host != "testclient" and is_protected:
        limit = 40
        bucket_key = f"{client_host}:{path.split('/')[3] if len(path.split('/')) > 3 else 'api'}"
        now = time.monotonic()
        bucket = _RATE_BUCKETS[bucket_key]
        while bucket and (now - bucket[0]) > _RATE_WINDOW_SEC:
            bucket.popleft()
        if len(bucket) >= limit:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please wait a moment and try again."}
            )
        bucket.append(now)
    return await call_next(request)


# CORS setup (supports localhost dev, explicit production origins, and Vercel preview/prod domains)
_raw_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
]
for raw_group in (settings.FRONTEND_URL_PROD, settings.CORS_ORIGINS):
    if raw_group:
        for origin in raw_group.split(","):
            cleaned = origin.strip().rstrip("/")
            if cleaned and cleaned not in _raw_origins:
                _raw_origins.append(cleaned)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_raw_origins,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Supabase Client only when explicitly configured
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_SERVICE_ROLE_KEY = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_SECRET_KEY", "")).strip()
supabase: Client | None = None
if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY:
    try:
        supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    except Exception as e:
        logger.warning(f"Failed to initialize Supabase client: {e}")

# Include modular routers
app.include_router(auth.router, prefix="/api/v1")
app.include_router(documents.router, prefix="/api/v1")
app.include_router(chat.router, prefix="/api/v1")
app.include_router(cases.router, prefix="/api/v1")
app.include_router(risk.router, prefix="/api/v1")
app.include_router(comparison.router, prefix="/api/v1")


class DocumentProcessRequest(BaseModel):
    document_id: str
    file_path: str


# Background worker function to process PDF & Extract Risks
def process_document_background(document_id: str, file_path: str):
    if not supabase:
        print(f"Supabase client not initialized. Cannot process document: {document_id}")
        return

    try:
        print(f"Starting processing for document: {document_id}")

        # 1. Update status to 'processing'
        supabase.table("documents").update({"status": "processing"}).eq("id", document_id).execute()

        # 2. Download file from Supabase storage bucket 'documents'
        res = supabase.storage.from_("documents").download(file_path)

        with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as temp_file:
            temp_file.write(res)
            temp_path = temp_file.name

        # 3. Extract text using PyPDF
        reader = PdfReader(temp_path)
        full_text = ""
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                full_text += page_text + "\n"

        os.remove(temp_path)  # Clean up temp file

        # 4. Generate AI Summary & Risk Analysis using official Gemini provider
        from app.ai.gemini_provider import analyze_legal_text_structured
        ai_res = analyze_legal_text_structured(full_text[:15000])
        doc_summary = ai_res.executive_summary or "Legal summary generated."

        # 5. Insert analysis into risk_clauses table if supabase is active
        supabase.table("risk_clauses").insert({
            "document_id": document_id,
            "clause_text": "AI Risk Analysis generated from document review.",
            "risk_level": "medium",
            "is_verified": False
        }).execute()

        # 6. Update document record with summary and 'processed' status
        supabase.table("documents").update({
            "status": "processed",
            "summary": doc_summary
        }).eq("id", document_id).execute()

        print(f"Successfully processed document: {document_id}")

    except Exception as e:
        print(f"Error processing document {document_id}: {str(e)}")
        try:
            supabase.table("documents").update({"status": "failed"}).eq("id", document_id).execute()
        except Exception as inner_e:
            print(f"Failed to update error status for {document_id}: {inner_e}")


@app.post("/api/v1/documents/process")
def trigger_document_processing(payload: DocumentProcessRequest, background_tasks: BackgroundTasks):
    # Trigger background processing so HTTP request responds immediately
    background_tasks.add_task(process_document_background, payload.document_id, payload.file_path)
    return {"status": "success", "message": "Document processing started in background", "document_id": payload.document_id}


@app.get("/")
def read_root():
    return {"status": "ok", "app": "LEXIAI Backend API"}


@app.get("/health")
def health_check():
    db_status = "ok"
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as e:
        logger.error(f"Health check DB error: {e}")
        raise HTTPException(status_code=503, detail="Database unavailable")
    return {"status": "healthy", "database": db_status, "environment": settings.ENVIRONMENT}
