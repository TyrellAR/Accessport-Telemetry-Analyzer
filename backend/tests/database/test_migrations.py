"""Integration tests for Alembic database migrations."""

import os
import subprocess
import sys
from pathlib import Path
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from backend.app.database.models import DatalogModel, TelemetrySampleModel

PROJECT_ROOT = Path(__file__).resolve().parents[3]

EXPECTED_STRING_LENGTHS = {
    "filename": 255,
    "accessport_model": 100,
    "firmware_version": 100,
    "vehicle": 255,
    "reflash_tune": 255,
    "realtime_tune": 255,
}


def run_alembic(database_url: str, *args: str) -> str:
    """Execute an Alembic command against an isolated test database."""

    environment = os.environ.copy()
    environment.update(
        {
            "APP_ENV": "testing",
            "DATABASE_URL": database_url,
            "DEBUG": "false",
            "DATABASE_ECHO": "false",
        }
    )

    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "alembic",
            "-c",
            str(PROJECT_ROOT / "alembic.ini"),
            *args,
        ],
        cwd=PROJECT_ROOT,
        env=environment,
        capture_output=True,
        text=True,
        timeout=60,
    )

    assert result.returncode == 0, result.stdout + result.stderr

    return result.stdout


def verify_schema(database_url: str) -> None:
    """Verify the migrated database schema and ORM compatibility."""

    engine = create_engine(database_url, hide_parameters=True)

    try:
        inspector = inspect(engine)

        tables = inspector.get_table_names()

        assert "datalogs" in tables
        assert "telemetry_samples" in tables
        assert "alembic_version" in tables

        columns = {
            column["name"]: column for column in inspector.get_columns("datalogs")
        }

        for name, length in EXPECTED_STRING_LENGTHS.items():
            assert columns[name]["type"].length == length

        assert columns["filename"]["nullable"] is False

        foreign_keys = inspector.get_foreign_keys("telemetry_samples")

        assert any(
            foreign_key["referred_table"] == "datalogs"
            and foreign_key["constrained_columns"] == ["datalog_id"]
            and foreign_key["referred_columns"] == ["id"]
            for foreign_key in foreign_keys
        )

        indexes = inspector.get_indexes("telemetry_samples")

        assert any(index["column_names"] == ["datalog_id"] for index in indexes)

        # Verify persistence against the migrated schema.
        with Session(engine) as session:
            datalog = DatalogModel(filename="migration_test.csv")

            datalog.telemetry_samples.append(
                TelemetrySampleModel(
                    timestamp=1.0,
                    rpm=3500.0,
                    boost=12.5,
                )
            )

            session.add(datalog)
            session.flush()

            datalog_id = datalog.id
            session.commit()

        # Verify persistence through a new session.
        with Session(engine) as session:
            stored = session.get(DatalogModel, datalog_id)

            assert stored is not None
            assert stored.filename == "migration_test.csv"
            assert len(stored.telemetry_samples) == 1
            assert stored.telemetry_samples[0].rpm == 3500.0
            assert stored.telemetry_samples[0].boost == 12.5

    finally:
        engine.dispose()


def verify_migration_lifecycle(database_url: str) -> None:
    """Verify upgrade, schema consistency, downgrade, and re-upgrade."""

    run_alembic(database_url, "upgrade", "head")

    current = run_alembic(database_url, "current")
    assert "(head)" in current

    run_alembic(database_url, "check")

    verify_schema(database_url)

    run_alembic(database_url, "downgrade", "base")

    engine = create_engine(database_url, hide_parameters=True)

    try:
        tables = inspect(engine).get_table_names()

        assert "datalogs" not in tables
        assert "telemetry_samples" not in tables

    finally:
        engine.dispose()

    run_alembic(database_url, "upgrade", "head")
    run_alembic(database_url, "check")

    verify_schema(database_url)


def test_sqlite_migration_lifecycle(tmp_path):
    """Verify migrations against a temporary SQLite database."""

    database_url = f"sqlite:///{tmp_path / 'migration.db'}"

    verify_migration_lifecycle(database_url)


def test_postgresql_migration_lifecycle():
    """Verify migrations against an isolated PostgreSQL database."""

    configured_url = os.environ.get("ATA_TEST_POSTGRES_URL")

    if not configured_url:
        pytest.skip("PostgreSQL test database is not configured")

    base_url = make_url(configured_url)

    assert base_url.get_backend_name() == "postgresql"

    database_name = f"ata_migration_{uuid4().hex}"

    migration_url = base_url.set(database=database_name)

    admin_engine = create_engine(
        base_url,
        isolation_level="AUTOCOMMIT",
        hide_parameters=True,
    )

    database_created = False

    try:
        with admin_engine.connect() as connection:
            connection.execute(text(f'CREATE DATABASE "{database_name}"'))

        database_created = True

        verify_migration_lifecycle(migration_url.render_as_string(hide_password=False))

    finally:
        try:
            if database_created:
                with admin_engine.connect() as connection:
                    connection.execute(text(f'DROP DATABASE "{database_name}"'))
        finally:
            admin_engine.dispose()


def test_existing_datalog_becomes_private_after_upgrade(tmp_path):
    database_url = f"sqlite:///{tmp_path / 'visibility.db'}"

    run_alembic(database_url, "upgrade", "443dac179894")

    engine = create_engine(database_url, hide_parameters=True)

    try:
        with engine.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO datalogs (filename, created_at) "
                    "VALUES (:filename, CURRENT_TIMESTAMP)"
                ),
                {"filename": "existing.csv"},
            )

        run_alembic(database_url, "upgrade", "head")

        with Session(engine) as session:
            datalog = session.get(DatalogModel, 1)

            assert datalog is not None
            assert datalog.filename == "existing.csv"
            assert datalog.is_public is False

    finally:
        engine.dispose()
