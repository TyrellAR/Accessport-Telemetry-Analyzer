import logging
import tempfile

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from backend.app.core.security import is_admin, require_admin
from backend.app.database.database import get_db
from backend.app.database.repositories.datalog import DatalogRepository
from backend.app.schemas.datalog import DatalogResponse, TelemetryPageResponse
from backend.app.schemas.metrics import TelemetryMetricsResponse
from backend.app.services.analysis.metrics import TelemetryMetricsServices
from backend.app.services.ingestion.normalizer import NormalizationError
from backend.app.services.ingestion.parser import ParseError
from backend.app.services.ingestion.service import DatalogIngestionService
from backend.app.services.ingestion.validator import ValidationError
from backend.app.services.persistence.datalog import DatalogPersistenceService

logger = logging.getLogger(__name__)

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
UPLOAD_CHUNK_SIZE = 1024 * 1024

router = APIRouter(
    prefix="/api/logs",
    tags=["datalogs"],
)


@router.get("", response_model=list[DatalogResponse])
def get_datalogs(
    db: Session = Depends(get_db),
    admin: bool = Depends(is_admin),
):
    """Return datalogs accessible to the requester."""

    repository = DatalogRepository(db)

    return repository.get_all(public_only=not admin)


@router.get("/{datalog_id}", response_model=DatalogResponse)
def get_datalog(
    datalog_id: int,
    db: Session = Depends(get_db),
    admin: bool = Depends(is_admin),
):
    """Return an accessible datalog by ID."""

    repository = DatalogRepository(db)

    datalog = repository.get_by_id(
        datalog_id,
        public_only=not admin,
    )

    if datalog is None:
        raise HTTPException(
            status_code=404,
            detail="Datalog not found",
        )

    return datalog


@router.get(
    "/{datalog_id}/telemetry",
    response_model=TelemetryPageResponse,
)
def get_datalog_telemetry(
    datalog_id: int,
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    admin: bool = Depends(is_admin),
) -> TelemetryPageResponse:
    """Return a paginated collection of telemetry samples."""

    repository = DatalogRepository(db)

    datalog = repository.get_by_id(
        datalog_id,
        public_only=not admin,
    )

    if datalog is None:
        raise HTTPException(
            status_code=404,
            detail="Datalog not found",
        )

    samples = repository.get_telemetry_samples(
        datalog_id,
        limit=limit,
        offset=offset,
    )

    total = repository.count_telemetry_samples(datalog_id)

    return TelemetryPageResponse(
        samples=samples,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{datalog_id}/metrics",
    response_model=TelemetryMetricsResponse,
)
def get_datalog_metrics(
    datalog_id: int,
    db: Session = Depends(get_db),
    admin: bool = Depends(is_admin),
):
    """Return aggregated telemetry statistics for a datalog."""

    repository = DatalogRepository(db)
    metrics_service = TelemetryMetricsServices(repository)

    metrics = metrics_service.get_metrics(datalog_id, public_only=not admin)

    if metrics is None:
        raise HTTPException(
            status_code=404,
            detail="Datalog not found",
        )
    return metrics


@router.delete("/{datalog_id}", dependencies=[Depends(require_admin)])
def delete_datalog(
    datalog_id: int,
    db: Session = Depends(get_db),
):
    """Delete a datalog by ID."""

    repository = DatalogRepository(db)

    deleted = repository.delete(datalog_id)

    if not deleted:
        raise HTTPException(
            status_code=404,
            detail="Datalog not found",
        )
    db.commit()

    return {"detail": "Datalog deleted"}


@router.post(
    "/upload", response_model=DatalogResponse, dependencies=[Depends(require_admin)]
)
def upload_datalog(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Upload, ingest, and persist a COBB Accessport datalog."""

    try:
        if not file.filename or not file.filename.lower().endswith(".csv"):
            raise HTTPException(
                status_code=422,
                detail="The program only accepts .csv files",
            )

        if len(file.filename) > 255:
            raise HTTPException(
                status_code=422,
                detail="Filename exceeds 255 characters",
            )

        if file.size is not None and file.size > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail="CSV file exceeds the maximum upload size",
            )

        with tempfile.NamedTemporaryFile(suffix=".csv") as temp_file:
            total_bytes = 0

            while chunk := file.file.read(UPLOAD_CHUNK_SIZE):
                total_bytes += len(chunk)

                if total_bytes > MAX_UPLOAD_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail="CSV file exceeds the maximum upload size",
                    )

                temp_file.write(chunk)

            temp_file.flush()

            ingestion_service = DatalogIngestionService()

            datalog = ingestion_service.ingest(
                temp_file.name,
                file.filename,
            )

            repository = DatalogRepository(db)
            persistence_service = DatalogPersistenceService(repository)

            datalog_model = persistence_service.persist(datalog)

            db.commit()

            return datalog_model

    except (ParseError, ValidationError, NormalizationError) as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc

    except SQLAlchemyError as exc:
        db.rollback()

        logger.exception("Failed to persist uploaded datalog")

        raise HTTPException(
            status_code=500,
            detail="Failed to persist datalog",
        ) from exc

    finally:
        file.file.close()
