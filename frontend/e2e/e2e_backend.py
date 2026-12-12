import atexit
import os

from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import Header, HTTPException
from sqlalchemy import create_engine, delete
from sqlalchemy.orm import sessionmaker

from backend.app.main import app
from backend.app.database.database import get_db
from backend.app.database.models import (
    Base,
    DatalogModel,
    TelemetrySampleModel,
)


# Require an explicitly configured E2E environment.
reset_token = os.environ.get("ATA_E2E_RESET_TOKEN")

if not reset_token:
    raise RuntimeError("ATA_E2E_RESET_TOKEN must be configured.")


# Create an isolated, temporary database.
temp_directory = TemporaryDirectory(prefix="ata-e2e-")

database_path = Path(temp_directory.name) / "test.db"

engine = create_engine(
    f"sqlite:///{database_path}",
    connect_args={"check_same_thread": False},
)

TestingSessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)

Base.metadata.create_all(bind=engine)


def override_get_db():
    db = TestingSessionLocal()

    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@app.get("/__e2e/health", include_in_schema=False)
def e2e_health():
    return {"environment": "e2e", "status": "ok"}


@app.post("/__e2e/reset", include_in_schema=False)
def reset_database(
    x_e2e_token: str | None = Header(default=None),
):
    if x_e2e_token != reset_token:
        raise HTTPException(
            status_code=403,
            detail="Invalid E2E reset token",
        )

    with TestingSessionLocal.begin() as db:
        db.execute(delete(TelemetrySampleModel))
        db.execute(delete(DatalogModel))

    return {"environment": "e2e", "status": "reset"}


def cleanup():
    engine.dispose()
    temp_directory.cleanup()


atexit.register(cleanup)