import pytest
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from backend.app.core.config import Settings
from backend.app.database import database
from backend.app.database.database import create_database_engine
from backend.app.database.models import Base, DatalogModel


def test_create_sqlite_engine():
    settings = Settings(
        _env_file=None,
        app_env="testing",
        database_url="sqlite:///:memory:",
        database_echo=False,
    )

    engine = create_database_engine(settings)

    try:
        assert engine.dialect.name == "sqlite"

        with engine.connect() as connection:
            assert connection.execute(text("SELECT 1")).scalar() == 1
    finally:
        engine.dispose()


def test_create_postgresql_engine():
    settings = Settings(
        _env_file=None,
        app_env="testing",
        database_url=("postgresql+psycopg://ata:password@localhost:5432/ata"),
        database_echo=False,
        database_pool_size=5,
        database_max_overflow=10,
    )

    engine = create_database_engine(settings)

    try:
        assert engine.dialect.name == "postgresql"
        assert engine.dialect.driver == "psycopg"
        assert engine.pool.size() == 5
        assert engine.hide_parameters is True
    finally:
        engine.dispose()


def test_create_database_tables():
    settings = Settings(
        _env_file=None,
        app_env="testing",
        database_url="sqlite:///:memory:",
    )

    engine = create_database_engine(settings)

    try:
        Base.metadata.create_all(bind=engine)

        tables = inspect(engine).get_table_names()

        assert "datalogs" in tables
        assert "telemetry_samples" in tables
    finally:
        engine.dispose()


def test_database_session_persistence():
    settings = Settings(
        _env_file=None,
        app_env="testing",
        database_url="sqlite:///:memory:",
    )

    engine = create_database_engine(settings)

    try:
        Base.metadata.create_all(bind=engine)

        with Session(engine) as session:
            datalog = DatalogModel(filename="test.csv")

            session.add(datalog)
            session.commit()

            datalog_id = datalog.id

        with Session(engine) as session:
            stored_datalog = session.get(
                DatalogModel,
                datalog_id,
            )

            assert stored_datalog is not None
            assert stored_datalog.filename == "test.csv"
    finally:
        engine.dispose()


def test_database_tables_are_created(monkeypatch):
    settings = Settings(
        _env_file=None,
        app_env="testing",
        database_url="sqlite:///:memory:",
    )

    test_engine = create_database_engine(settings)

    try:
        monkeypatch.setattr(database, "engine", test_engine)

        database.init_db()

        tables = inspect(test_engine).get_table_names()

        assert "datalogs" in tables
        assert "telemetry_samples" in tables
    finally:
        test_engine.dispose()


def test_init_db_rejects_production(monkeypatch):
    from backend.app.database import database

    monkeypatch.setattr(
        database.settings,
        "app_env",
        "production",
    )

    with pytest.raises(
        RuntimeError,
        match="Production database schemas must be managed through Alembic",
    ):
        database.init_db()
