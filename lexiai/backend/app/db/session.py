import logging
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker
from app.core.config import settings

logger = logging.getLogger(__name__)

is_sqlite = settings.DATABASE_URL.startswith("sqlite")
engine_kwargs = (
    {"connect_args": {"check_same_thread": False}}
    if is_sqlite
    else {"pool_pre_ping": True, "pool_recycle": 300, "pool_size": 5, "max_overflow": 10}
)

engine = create_engine(settings.DATABASE_URL, **engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def ensure_schema():
    """Create tables and add columns introduced after the first deploy."""
    from app.db.base import Base

    Base.metadata.create_all(bind=engine)
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    statements: list[str] = []
    if "users" in tables:
        columns = {column["name"] for column in inspector.get_columns("users")}
        for name in ("full_name", "bar_number", "jurisdiction"):
            if name not in columns:
                statements.append(f"ALTER TABLE users ADD COLUMN {name} VARCHAR")
    if statements:
        with engine.begin() as conn:
            for statement in statements:
                conn.execute(text(statement))
        logger.info("Applied additive user profile columns: %s", ", ".join(statements))

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
