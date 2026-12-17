from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.orm import Session, sessionmaker

from backend.app.core.config import Settings, get_settings
from backend.app.database.models import Base


def create_database_engine(settings: Settings) -> Engine:
    """Create a database engine using application settings."""

    database_url = make_url(settings.database_url.get_secret_value())

    if database_url.get_backend_name() == "sqlite":
        return create_engine(
            database_url,
            echo=settings.database_echo,
            connect_args={"check_same_thread": False},
        )

    return create_engine(
        database_url,
        echo=settings.database_echo,
        pool_pre_ping=True,
        pool_size=settings.database_pool_size,
        max_overflow=settings.database_max_overflow,
        pool_timeout=5,
        connect_args={"connect_timeout": 3},
        hide_parameters=True,
    )


settings = get_settings()

engine = create_database_engine(settings)

Sessionlocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
)


def init_db() -> None:
    """Create database tables for development and testing."""

    if settings.app_env == "production":
        raise RuntimeError(
            "Production database schemas must be managed through Alembic."
        )

    Base.metadata.create_all(bind=engine)


def get_db() -> Generator[Session, None, None]:
    """Provide a database session to FastAPI endpoints."""

    db = Sessionlocal()

    try:
        yield db
    finally:
        db.close()
