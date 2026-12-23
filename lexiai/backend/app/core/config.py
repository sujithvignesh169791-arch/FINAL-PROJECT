import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent

class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    DATABASE_URL: str = f"sqlite:///{BACKEND_DIR / 'lexiai.db'}"
    SECRET_KEY: str = "supersecretkey12345"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    FRONTEND_URL_PROD: str = "https://lexiai.com"
    CORS_ORIGINS: str = ""
    CORS_ORIGIN_REGEX: str = r"^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$|^https://[a-zA-Z0-9-]+\.vercel\.app$"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GEMINI_EMBEDDING_MODEL: str = "text-embedding-004"
    NVIDIA_API_KEY: str = ""
    NVIDIA_BASE_URL: str = "https://integrate.api.nvidia.com/v1"
    NVIDIA_MODEL: str = "nvidia/nemotron-3.5-lightning-30b-a3b"
    NVIDIA_EMBEDDING_MODEL: str = "nvidia/nemotron-3.5-embed-1b"
    AI_PROVIDER: str = "nvidia"  # "gemini", "nvidia", or "auto"
    CHROMA_PERSIST_DIR: str = str(BACKEND_DIR / "chroma_db")
    DATASET_ROOT_PATH: str = r"C:\Users\SK\Desktop\datasets"
    PUBLIC_CORPUS_COLLECTION_PREFIX: str = "lexiai_public_corpus"
    USER_DOCUMENTS_COLLECTION_PREFIX: str = "lexiai_documents"
    CHUNK_SIZE: int = 1000
    CHUNK_OVERLAP: int = 200
    TOP_K_CHUNKS: int = 6

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        extra="ignore"
    )

settings = Settings()

def _normalize_database_url(url: str) -> str:
    cleaned = (url or "").strip()
    if cleaned.startswith("postgres://"):
        cleaned = "postgresql://" + cleaned[len("postgres://"):]
    if cleaned.startswith("sqlite:///./"):
        rel_name = cleaned.replace("sqlite:///./", "", 1)
        cleaned = f"sqlite:///{BACKEND_DIR / rel_name}"
    if cleaned.startswith("sqlite:///"):
        cleaned = cleaned.replace("\\", "/")
    return cleaned

settings.DATABASE_URL = _normalize_database_url(settings.DATABASE_URL)
