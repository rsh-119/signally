"""SQLAlchemy engine/session scaffold — the persistence layer for saved reports,
agent run history, etc. Not wired into any endpoint yet; import `get_db` as a
FastAPI dependency once a model/table is added.
"""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings

engine = create_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
