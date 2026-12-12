from fastapi import FastAPI

from backend.app.api.datalog import router as datalog_router
from backend.app.core.config import get_settings

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    description="API for analyzing vehicle telemetry data",
    version=settings.app_version,
    debug=settings.debug,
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
