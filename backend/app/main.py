import logging
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from backend.app.api.datalog import router as datalog_router
from backend.app.core.config import get_settings
from backend.app.core.rate_limit import RateLimitMiddleware
from backend.app.database.database import get_db

settings = get_settings()
logger = logging.getLogger(__name__)

app = FastAPI(
    title=settings.app_name,
    description="API for analyzing vehicle telemetry data",
    version=settings.app_version,
    debug=settings.debug,
    docs_url=(None if settings.app_env == "production" else "/docs"),
    redoc_url=(None if settings.app_env == "production" else "/redoc"),
    openapi_url=(None if settings.app_env == "production" else "/openapi.json"),
)
if settings.public_demo_mode:
    app.add_middleware(
        RateLimitMiddleware,
        rate=20,
        capacity=40,
    )

app.include_router(datalog_router)


@app.get("/")
async def root():
    return {
        "message": "Welcome to the Accessport Telemetry Analyzer API",
        "name": settings.app_name,
        "version": settings.app_version,
        "status": "online",
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


@app.get("/ready")
def readiness_check(db: Annotated[Session, Depends(get_db)]):
    """Verify that the application can communicate with its database."""

    try:
        db.execute(text("SELECT 1"))

    except SQLAlchemyError:
        logger.warning("Database readiness check failed")

        raise HTTPException(
            status_code=503,
            detail="Service temporarily unavailable",
        ) from None

    return {"status": "ready"}
