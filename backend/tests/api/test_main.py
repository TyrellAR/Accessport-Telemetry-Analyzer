from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend.app.api import datalog as datalog_api
from backend.app.core.config import Settings, get_settings
from backend.app.database.database import get_db
from backend.app.database.models import Base, DatalogModel, TelemetrySampleModel
from backend.app.main import app


@pytest.fixture
def test_db():
    test_engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(test_engine)

    yield test_engine

    test_engine.dispose()


def override_get_db(test_db):
    def _get_db():
        with Session(test_db) as session:
            yield session

    return _get_db


@pytest.fixture
def public_demo_client(test_db):
    """Provide an isolated API client with public demo access enabled."""

    token = "a" * 64

    settings = Settings(
        _env_file=None,
        app_env="testing",
        public_demo_mode=True,
        admin_api_token=token,
    )

    with Session(test_db) as session:
        public_log = DatalogModel(
            filename="public.csv",
            is_public=True,
        )

        private_log = DatalogModel(
            filename="private.csv",
        )

        for datalog in (public_log, private_log):
            datalog.telemetry_samples.append(
                TelemetrySampleModel(
                    timestamp=1.0,
                    rpm=3000.0,
                    boost=5.0,
                    afr=14.7,
                    coolant_temp=190.0,
                )
            )

        session.add_all([public_log, private_log])
        session.commit()

        public_id = public_log.id
        private_id = private_log.id

        assert private_log.is_public is False

    previous_overrides = app.dependency_overrides.copy()

    app.dependency_overrides[get_db] = override_get_db(test_db)
    app.dependency_overrides[get_settings] = lambda: settings

    try:
        with TestClient(app) as demo_client:
            yield demo_client, public_id, private_id, token

    finally:
        app.dependency_overrides.clear()
        app.dependency_overrides.update(previous_overrides)


client = TestClient(app)


def test_health_check():

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_readiness_check(test_db):
    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        response = client.get("/ready")

        assert response.status_code == 200
        assert response.json() == {"status": "ready"}

    finally:
        app.dependency_overrides.pop(get_db, None)


def test_readiness_check_database_unavailable():
    class UnavailableSession:
        def execute(self, *args, **kwargs):
            raise SQLAlchemyError("Simulated database failure")

    def unavailable_db():
        yield UnavailableSession()

    app.dependency_overrides[get_db] = unavailable_db

    try:
        response = client.get("/ready")

        assert response.status_code == 503
        assert response.json() == {"detail": "Service temporarily unavailable"}

        assert "Simulated database failure" not in response.text

        health_response = client.get("/health")

        assert health_response.status_code == 200
        assert health_response.json() == {"status": "healthy"}

    finally:
        app.dependency_overrides.pop(get_db, None)


def test_get_datalogs(test_db):
    app.dependency_overrides[get_db] = override_get_db(test_db)
    response = client.get("/api/logs")

    assert response.status_code == 200
    assert response.json() == []

    app.dependency_overrides.clear()


def test_get_datalogs_returns_datalogs(test_db):
    app.dependency_overrides[get_db] = override_get_db(test_db)

    with Session(test_db) as session:
        datalog_1 = DatalogModel(
            filename="datalog1.csv",
            vehicle="2021 USDM WRX",
        )
        datalog_2 = DatalogModel(
            filename="datalog2.csv",
            vehicle="2021 USDM WRX",
        )
        session.add_all([datalog_1, datalog_2])
        session.commit()

    response = client.get("/api/logs")

    assert response.status_code == 200

    data = response.json()

    assert len(data) == 2
    assert data[0]["filename"] == "datalog1.csv"
    assert data[0]["vehicle"] == "2021 USDM WRX"
    assert data[1]["filename"] == "datalog2.csv"
    assert data[1]["vehicle"] == "2021 USDM WRX"

    app.dependency_overrides.clear()


def test_get_datalog_by_id(test_db):
    app.dependency_overrides[get_db] = override_get_db(test_db)

    with Session(test_db) as session:
        datalog = DatalogModel(
            filename="datalog3.csv",
            vehicle="2021 USDM WRX",
        )
        session.add(datalog)
        session.commit()
        datalog_id = datalog.id

    response = client.get(f"/api/logs/{datalog_id}")

    assert response.status_code == 200

    data = response.json()

    assert data["id"] == datalog_id
    assert data["filename"] == "datalog3.csv"
    assert data["vehicle"] == "2021 USDM WRX"

    app.dependency_overrides.clear()


def test_get_datalog_by_id_not_found(test_db):
    app.dependency_overrides[get_db] = override_get_db(test_db)

    response = client.get("/api/logs/999")

    assert response.status_code == 404
    assert response.json() == {"detail": "Datalog not found"}

    app.dependency_overrides.clear()


def test_get_datalog_telemetry(test_db):
    """Test retrieving telemetry samples for a datalog."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog = DatalogModel(
            filename="telemetry_test.csv",
            vehicle="2021 USDM WRX",
        )

        sample_1 = TelemetrySampleModel(
            timestamp=1.0,
            rpm=2500,
            speed=30,
            coolant_temp=190,
            boost=12.5,
            datalog=datalog,
        )

        sample_2 = TelemetrySampleModel(
            timestamp=2.0,
            rpm=3000,
            speed=35,
            coolant_temp=191,
            boost=14.0,
            datalog=datalog,
        )

        with Session(test_db) as session:
            session.add(datalog)
            session.add_all([sample_1, sample_2])
            session.commit()

            datalog_id = datalog.id

        with TestClient(app) as client:
            response = client.get(f"/api/logs/{datalog_id}/telemetry")

            assert response.status_code == 200

            data = response.json()

            # Validate pagination metadata.
            assert data["total"] == 2
            assert data["limit"] == 100
            assert data["offset"] == 0

            # Extract the telemetry samples.
            samples = data["samples"]

            assert len(samples) == 2

            assert samples[0]["timestamp"] == 1.0
            assert samples[0]["rpm"] == 2500
            assert samples[0]["speed"] == 30
            assert samples[0]["coolant_temp"] == 190
            assert samples[0]["boost"] == 12.5

            assert samples[1]["timestamp"] == 2.0
            assert samples[1]["rpm"] == 3000
            assert samples[1]["speed"] == 35
            assert samples[1]["coolant_temp"] == 191
            assert samples[1]["boost"] == 14.0

    finally:
        app.dependency_overrides.clear()


def test_get_datalog_telemetry_not_found(test_db):
    """Test retrieving telemetry for a nonexisting datalog."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        with TestClient(app) as client:
            response = client.get("/api/logs/999/telemetry")

            assert response.status_code == 404
            assert response.json()["detail"] == "Datalog not found"

    finally:
        app.dependency_overrides.clear()


def test_delete_datalog(test_db):
    app.dependency_overrides[get_db] = override_get_db(test_db)

    with TestClient(app) as client:
        datalog = DatalogModel(
            filename="delete_test.csv",
            accessport_model="AP3-SUB-004",
            firmware_version="1.7.6.0-28208",
            vehicle="2021 US WRX",
        )

        with Session(test_db) as session:
            session.add(datalog)
            session.commit()
            datalog_id = datalog.id

        response = client.delete(f"/api/logs/{datalog_id}")

        assert response.status_code == 200
        assert response.json() == {"detail": "Datalog deleted"}

        response = client.get(f"/api/logs/{datalog_id}")

        assert response.status_code == 404


def test_delete_datalog_not_found(test_db):
    app.dependency_overrides[get_db] = override_get_db(test_db)

    with TestClient(app) as client:
        response = client.delete("/api/logs/999")

        assert response.status_code == 404
        assert response.json() == {"detail": "Datalog not found"}


def test_delete_datalog_cascades_telemetry_samples(test_db):
    app.dependency_overrides[get_db] = override_get_db(test_db)

    with TestClient(app) as client:
        datalog = DatalogModel(
            filename="cascade_test.csv",
            accessport_model="AP3-SUB-004",
            firmware_version="1.7.6.0-28208",
            vehicle="2021 USDM WRX",
        )

        sample_1 = TelemetrySampleModel(
            timestamp=1.0,
            rpm=2500,
            speed=30,
            datalog=datalog,
        )

        sample_2 = TelemetrySampleModel(
            timestamp=2.0,
            rpm=3000,
            speed=35,
            datalog=datalog,
        )

        with Session(test_db) as session:
            session.add(datalog)
            session.add_all([sample_1, sample_2])
            session.commit()

            datalog_id = datalog.id
            sample_1_id = sample_1.id
            sample_2_id = sample_2.id

        response = client.delete(f"/api/logs/{datalog_id}")

        assert response.status_code == 200

        with Session(test_db) as session:
            deleted_datalog = session.get(
                DatalogModel,
                datalog_id,
            )

            deleted_sample_1 = session.get(
                TelemetrySampleModel,
                sample_1_id,
            )
            deleted_sample_2 = session.get(
                TelemetrySampleModel,
                sample_2_id,
            )

        assert deleted_datalog is None
        assert deleted_sample_1 is None
        assert deleted_sample_2 is None


def test_upload_datalog(test_db):
    """Test uploading a valid COBB Accessport datalog."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        with TestClient(app) as client:
            with open("data/sample/datalog57.csv", "rb") as file:
                response = client.post(
                    "/api/logs/upload",
                    files={
                        "file": (
                            "datalog57.csv",
                            file,
                            "text/csv",
                        )
                    },
                )

                assert response.status_code == 200

                data = response.json()

                assert data["filename"] == "datalog57.csv"
                assert data["accessport_model"] == "AP3-SUB-004"
                assert data["vehicle"] == "2021 USDM WRX MT CCF Gen2"

    finally:
        app.dependency_overrides.clear()


def test_upload_empty_csv_returns_422(test_db):
    """Test uploading an empty CSV returns a 422 error."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/logs/upload",
                files={
                    "file": (
                        "empty.csv",
                        "time (sec), RPM (RPM), Vehicle Speed (mph), Coolant Temp (F)\n",
                        "text/csv",
                    ),
                },
            )

            assert response.status_code == 422
            assert response.json()["detail"] == "CSV file is empty"

    finally:
        app.dependency_overrides.clear()


def test_upload_insufficient_datalog_returns_422(test_db):
    """Test uploading a CSV with too few telemetry rows returns 422."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/logs/upload",
                files={
                    "file": (
                        "insufficient.csv",
                        (
                            "time (sec), (RPM), Vehicle Speed (mph), Coolant Temp (F)\n"
                            "0,800,0,190\n"
                        ),
                        "test/csv",
                    ),
                },
            )

            assert response.status_code == 422
            assert response.json()["detail"] == (
                "Telemetry has only 1 rows, need at least 10"
            )

    finally:
        app.dependency_overrides.clear()


def test_upload_invalid_file_type_returns_422(test_db):
    """Test that uploading a non-CSV file return 422."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/logs/upload",
                files={
                    "file": (
                        "wrong_file_type.txt",
                        (
                            "time (sec),RPM (RPM),Vehicle Speed (mph),Coolant Temp (F)\n"
                            "0,800,0,190\n"
                            "1,900,1,190\n"
                            "2,1000,2,191\n"
                            "3,1100,3,191\n"
                            "4,1200,4,192\n"
                            "5,1300,5,192\n"
                            "6,1400,6,193\n"
                            "7,1500,7,193\n"
                            "8,1600,8,194\n"
                            "9,1700,9,194\n"
                        ),
                        "text/plain",
                    ),
                },
            )

            assert response.status_code == 422
            assert response.json()["detail"] == "The program only accepts .csv files"

    finally:
        app.dependency_overrides.clear()


def test_get_datalog_telemetry_pagination(test_db):
    """Test retrieving telemetry samples for a datalog with pagination."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog = DatalogModel(
            filename="telemetry_pagination_test.csv",
            vehicle="2021 USDM WRX",
        )

        samples = [
            TelemetrySampleModel(
                timestamp=float(i),
                rpm=2000 + i * 100,
                speed=20 + i,
                coolant_temp=190 + i,
                boost=10.0 + i * 0.5,
                datalog=datalog,
            )
            for i in range(1, 21)
        ]

        with Session(test_db) as session:
            # Add a datalog and 20 telemetry samples to the test database
            session.add(datalog)
            session.add_all(samples)
            session.commit()

            datalog_id = datalog.id

        with TestClient(app) as client:
            # testClient communicaties with the FastAPI app, which uses the overridden get_db dependency to use the test database
            response = client.get(f"/api/logs/{datalog_id}/telemetry?limit=2&offset=2")
            assert response.status_code == 200

            data = response.json()

            assert data["total"] == 20
            assert data["limit"] == 2
            assert data["offset"] == 2

            samples = data["samples"]

            assert len(samples) == 2
            assert samples[0]["timestamp"] == 3.0
            assert samples[1]["timestamp"] == 4.0

    finally:
        app.dependency_overrides.clear()


def test_get_datalog_telemetry_invalid_limit(test_db):
    """Reject telemetry requests with an invalid limit."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog = DatalogModel(
            filename="telemetry_invalid_limit_test.csv",
            vehicle="2021 USDM WRX",
        )
        with Session(test_db) as session:
            # establish a datalog in the test database
            session.add(datalog)
            session.commit()

            datalog_id = datalog.id

        with TestClient(app) as client:
            # testClient communicates with the FastAPI app, which uses the overridden get_db dependency to use the test database
            response = client.get(
                # get telemetry samples for the datalog with an invalid limit of 0 from api route base + /api/logs/ + datalog id
                f"/api/logs/{datalog_id}/telemetry?limit=0"
            )

            # assert unprocessable api or json response
            assert response.status_code == 422
            errors = response.json()["detail"]
            assert len(errors) > 0
            assert errors[0]["loc"] == ["query", "limit"]
            assert errors[0]["type"] == "greater_than_equal"

    finally:  # close the dependency override to avoid affecting other tests
        app.dependency_overrides.clear()


def test_get_datalog_telemetry_limit_exceeds_maximum(test_db):
    """Reject telemetry requests with a limit that exceeds the maximum allowed."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog = DatalogModel(
            filename="telemetry_exceed_limit_test.csv",
            vehicle="2021 USDM WRX",
        )
        with Session(test_db) as session:
            # establish a datalog in the test database
            session.add(datalog)
            session.commit()

            datalog_id = datalog.id

        with TestClient(app) as client:
            # testClient communicates with the FastAPI app, which uses the overridden get_db dependency to use the test database
            response = client.get(
                # get telemetry samples for the datalog with a limit that exceeds the maximum allowed (1000) from api route base + /api/logs/ + datalog id
                f"/api/logs/{datalog_id}/telemetry?limit=1001"
            )

            # assert unprocessable api or json response
            assert response.status_code == 422
            errors = response.json()["detail"]
            assert len(errors) > 0
            assert errors[0]["loc"] == ["query", "limit"]
            assert errors[0]["type"] == "less_than_equal"

    finally:  # close the dependency override to avoid affecting other tests
        app.dependency_overrides.clear()


def test_get_datalog_telemetry_invalid_offset(test_db):
    """Reject telemetry request with an invalid offset."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog = DatalogModel(
            filename="telemetry_invalid_offset_test.csv",
            vehicle="2021 USDM WRX",
        )

        with Session(test_db) as session:
            session.add(datalog)
            session.commit()

            datalog_id = datalog.id

        with TestClient(app) as client:
            response = client.get(f"/api/logs/{datalog_id}/telemetry?offset=-1")

            assert response.status_code == 422
            errors = response.json()["detail"]
            assert len(errors) > 0
            assert errors[0]["loc"] == ["query", "offset"]
            assert errors[0]["type"] == "greater_than_equal"

    finally:
        app.dependency_overrides.clear()


def test_get_datalog_telemetry_offset_beyond_records(test_db):
    """Test retrieving telemetry samples with an offset beyond the valid range of records"""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog = DatalogModel(
            filename="telemetry_offset_beyond_records_test.csv",
            vehicle="2021 USDM WRX",
        )

        samples = [
            TelemetrySampleModel(
                timestamp=float(i),
                rpm=2000 + i * 100,
                speed=20 + i,
                coolant_temp=190 + i,
                boost=10.0 + i * 0.5,
                datalog=datalog,
            )
            for i in range(1, 6)  # Create 5 telemetry samples
        ]

        with Session(test_db) as session:
            # Add a datalog and 5 telemetry samples to the test database
            session.add(datalog)
            session.add_all(samples)
            session.commit()

            datalog_id = datalog.id

        with TestClient(app) as client:
            # Request telemetry samples with an offset beyond the number of available records
            response = client.get(f"/api/logs/{datalog_id}/telemetry?limit=2&offset=10")

            assert response.status_code == 200

            assert response.json() == {
                "samples": [],
                "total": 5,
                "limit": 2,
                "offset": 10,
            }

    finally:
        app.dependency_overrides.clear()


def test_get_datalog_telemetry_no_samples(test_db):
    """Return an empty page for an existing datalog without samples."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog = DatalogModel(
            filename="empty_telemetry_test.csv",
            vehicle="2021 USDM WRX",
        )

        with Session(test_db) as session:
            session.add(datalog)
            session.commit()

            datalog_id = datalog.id

        with TestClient(app) as client:
            response = client.get(f"/api/logs/{datalog_id}/telemetry")

            assert response.status_code == 200

            assert response.json() == {
                "samples": [],
                "total": 0,
                "limit": 100,
                "offset": 0,
            }

    finally:
        app.dependency_overrides.clear()


@pytest.mark.parametrize(
    "total, limit, offset, expected_timestamps",
    [
        (23, 10, 20, [21.0, 22.0, 23.0]),
        (20, 10, 10, [float(i) for i in range(11, 21)]),
        (20, 10, 20, []),
    ],
    ids=[
        "partial_final_page",
        "exact_final_page",
        "offset_equals_total",
    ],
)
def test_get_datalog_telemetry_page_boundaries(
    test_db,
    total,
    limit,
    offset,
    expected_timestamps,
):
    """Verify pagination behavior at dataset boundaries."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog = DatalogModel(
            filename="pagination_boundary_test.csv",
            vehicle="2021 USDM WRX",
        )

        samples = [
            TelemetrySampleModel(
                timestamp=float(i),
                rpm=2000 + i * 100,
                datalog=datalog,
            )
            for i in range(1, total + 1)
        ]

        with Session(test_db) as session:
            session.add(datalog)
            session.add_all(samples)
            session.commit()

            datalog_id = datalog.id

        with TestClient(app) as client:
            response = client.get(
                f"/api/logs/{datalog_id}/telemetry",
                params={
                    "limit": limit,
                    "offset": offset,
                },
            )

            assert response.status_code == 200

            data = response.json()

            assert data["total"] == total
            assert data["limit"] == limit
            assert data["offset"] == offset

            assert len(data["samples"]) == len(expected_timestamps)

            assert [
                sample["timestamp"] for sample in data["samples"]
            ] == expected_timestamps

    finally:
        app.dependency_overrides.clear()


def test_get_datalog_telemetry_isolated_by_datalog_id(test_db):
    """Verify telemetry pages and totals are isolated by datalog."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog_a = DatalogModel(
            filename="datalog_a.csv",
        )

        datalog_b = DatalogModel(
            filename="datalog_b.csv",
        )

        samples_a = [
            TelemetrySampleModel(
                timestamp=float(i),
                rpm=2000 + i * 100,
                datalog=datalog_a,
            )
            for i in range(1, 6)
        ]

        samples_b = [
            TelemetrySampleModel(
                timestamp=float(i),
                rpm=3000 + i,
                datalog=datalog_b,
            )
            for i in range(101, 104)
        ]

        with Session(test_db) as session:
            session.add_all([datalog_a, datalog_b])
            session.add_all(samples_a + samples_b)
            session.commit()

            datalog_a_id = datalog_a.id
            datalog_b_id = datalog_b.id

        with TestClient(app) as client:
            response_a = client.get(
                f"/api/logs/{datalog_a_id}/telemetry",
                params={"limit": 2, "offset": 1},
            )

            assert response_a.status_code == 200

            data_a = response_a.json()

            assert data_a["total"] == 5
            assert data_a["limit"] == 2
            assert data_a["offset"] == 1

            assert [sample["timestamp"] for sample in data_a["samples"]] == [2.0, 3.0]

            response_b = client.get(f"/api/logs/{datalog_b_id}/telemetry")

            assert response_b.status_code == 200

            data_b = response_b.json()

            assert data_b["total"] == 3
            assert data_b["limit"] == 100
            assert data_b["offset"] == 0

            assert [sample["timestamp"] for sample in data_b["samples"]] == [
                101.0,
                102.0,
                103.0,
            ]

    finally:
        app.dependency_overrides.clear()


def test_get_datalog_telemetry_duplicate_timestamps(test_db):
    """Verify stable pagination when samples share timestamps."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog = DatalogModel(
            filename="duplicate_timestamps_test.csv",
        )

        samples = [
            TelemetrySampleModel(
                timestamp=1.0,
                rpm=2000,
                datalog=datalog,
            ),
            TelemetrySampleModel(
                timestamp=1.0,
                rpm=2100,
                datalog=datalog,
            ),
            TelemetrySampleModel(
                timestamp=1.0,
                rpm=2200,
                datalog=datalog,
            ),
            TelemetrySampleModel(
                timestamp=2.0,
                rpm=2300,
                datalog=datalog,
            ),
        ]

        with Session(test_db) as session:
            session.add(datalog)
            session.add_all(samples)
            session.commit()

            datalog_id = datalog.id

        with TestClient(app) as client:
            response_page_1 = client.get(
                f"/api/logs/{datalog_id}/telemetry",
                params={"limit": 2, "offset": 0},
            )

            response_page_2 = client.get(
                f"/api/logs/{datalog_id}/telemetry",
                params={"limit": 2, "offset": 2},
            )

            assert response_page_1.status_code == 200
            assert response_page_2.status_code == 200

            page_1 = response_page_1.json()
            page_2 = response_page_2.json()

            assert page_1["total"] == 4
            assert page_2["total"] == 4

            assert len(page_1["samples"]) == 2
            assert len(page_2["samples"]) == 2

            assert [sample["rpm"] for sample in page_1["samples"]] == [2000, 2100]

            assert [sample["rpm"] for sample in page_2["samples"]] == [2200, 2300]

    finally:
        app.dependency_overrides.clear()


def test_get_datalog_metrics(test_db):
    """Test retrieving aggregated telemetry metrics for a datalog."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog = DatalogModel(
            filename="metrics_test.csv",
            vehicle="2021 USDM WRX",
        )

        sample_1 = TelemetrySampleModel(
            timestamp=1.0,
            rpm=2000,
            speed=30,
            boost=10.0,
            afr=14.0,
            coolant_temp=190,
            datalog=datalog,
        )
        sample_2 = TelemetrySampleModel(
            timestamp=2.0,
            rpm=4000,
            speed=50,
            boost=20.0,
            afr=12.0,
            coolant_temp=200,
            datalog=datalog,
        )

        with Session(test_db) as session:
            session.add(datalog)
            session.add_all([sample_1, sample_2])
            session.commit()

            datalog_id = datalog.id

        with TestClient(app) as client:
            response = client.get(f"/api/logs/{datalog_id}/metrics")

            assert response.status_code == 200

            data = response.json()

            assert data["boost"] == {
                "minimum": 10.0,
                "maximum": 20.0,
                "average": 15.0,
            }

            assert data["rpm"] == {
                "minimum": 2000.0,
                "maximum": 4000.0,
                "average": 3000.0,
            }

            assert data["afr"] == {
                "minimum": 12.0,
                "maximum": 14.0,
                "average": 13.0,
            }

            assert data["coolant_temp"] == {
                "minimum": 190.0,
                "maximum": 200.0,
                "average": 195.0,
            }

    finally:
        app.dependency_overrides.clear()


def test_get_datalog_metrics_not_found(test_db):
    """Test retrieving metrics for a nonexistent datalog."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        with TestClient(app) as client:
            response = client.get("/api/logs/999/metrics")

            assert response.status_code == 404
            assert response.json() == {"detail": "Datalog not found"}

    finally:
        app.dependency_overrides.clear()


def test_get_datalog_metrics_no_samples(test_db):
    """Test metrics for a datalog with no telemetry samples."""

    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        datalog = DatalogModel(
            filename="empty_metrics.csv",
            vehicle="2021 USDM WRX",
        )

        with Session(test_db) as session:
            session.add(datalog)
            session.commit()

            datalog_id = datalog.id

        with TestClient(app) as client:
            response = client.get(f"/api/logs/{datalog_id}/metrics")

            assert response.status_code == 200

            data = response.json()

            expected_statistics = {
                "minimum": None,
                "maximum": None,
                "average": None,
            }

            assert data["boost"] == expected_statistics
            assert data["rpm"] == expected_statistics
            assert data["afr"] == expected_statistics
            assert data["coolant_temp"] == expected_statistics

    finally:
        app.dependency_overrides.clear()


@pytest.fixture
def upload_test_client(test_db):
    app.dependency_overrides[get_db] = override_get_db(test_db)

    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)


def create_upload_csv(
    timestamp="0.1",
    boost="5.0",
    oil_temp="210.0",
):
    header = (
        "Time (sec),RPM (RPM),Vehicle Speed (mph),"
        "Coolant Temp (F),Boost (psi),Oil Temp (F)\n"
    )

    rows = [f"{timestamp},2500,35,190,{boost},{oil_temp}\n" for _ in range(10)]

    return (header + "".join(rows)).encode("ascii")


def assert_empty_database(test_db):
    with Session(test_db) as session:
        datalog_count = session.scalar(select(func.count()).select_from(DatalogModel))

        sample_count = session.scalar(
            select(func.count()).select_from(TelemetrySampleModel)
        )

        assert datalog_count == 0
        assert sample_count == 0


def test_upload_exceeds_size_limit(
    upload_test_client,
    test_db,
    monkeypatch,
):
    monkeypatch.setattr(
        datalog_api,
        "MAX_UPLOAD_BYTES",
        100,
    )

    response = upload_test_client.post(
        "/api/logs/upload",
        files={
            "file": (
                "oversized.csv",
                b"x" * 101,
                "text/csv",
            )
        },
    )

    assert response.status_code == 413

    assert_empty_database(test_db)


@pytest.mark.parametrize(
    "csv_data",
    [
        create_upload_csv(timestamp=""),
        create_upload_csv(boost="inf"),
        create_upload_csv(oil_temp="-inf"),
        create_upload_csv(oil_temp="invalid"),
    ],
)
def test_upload_invalid_telemetry(
    upload_test_client,
    test_db,
    csv_data,
):
    response = upload_test_client.post(
        "/api/logs/upload",
        files={
            "file": (
                "invalid.csv",
                csv_data,
                "text/csv",
            )
        },
    )

    assert response.status_code == 422

    assert_empty_database(test_db)


def test_upload_missing_optional_values(
    upload_test_client,
    test_db,
):
    response = upload_test_client.post(
        "/api/logs/upload",
        files={
            "file": (
                "missing_optional.csv",
                create_upload_csv(boost=""),
                "text/csv",
            )
        },
    )

    assert response.status_code == 200

    datalog_id = response.json()["id"]

    response = upload_test_client.get(f"/api/logs/{datalog_id}/telemetry")

    assert response.status_code == 200

    samples = response.json()["samples"]

    assert len(samples) == 10
    assert all(sample["boost"] is None for sample in samples)

    with Session(test_db) as session:
        samples = session.scalars(
            select(TelemetrySampleModel).where(
                TelemetrySampleModel.datalog_id == datalog_id
            )
        ).all()

        assert len(samples) == 10
        assert all(sample.boost is None for sample in samples)


def test_upload_rolls_back_failed_persistence(
    upload_test_client,
    test_db,
    monkeypatch,
):
    def fail_after_insert(self, datalog):
        partial_datalog = self.repository.create(
            DatalogModel(filename="partial_insert.csv")
        )

        assert partial_datalog.id is not None

        raise SQLAlchemyError("Simulated persistence failure")

    monkeypatch.setattr(
        datalog_api.DatalogPersistenceService,
        "persist",
        fail_after_insert,
    )

    response = upload_test_client.post(
        "/api/logs/upload",
        files={
            "file": (
                "rollback.csv",
                create_upload_csv(),
                "text/csv",
            )
        },
    )

    assert response.status_code == 500

    assert response.json() == {"detail": "Failed to persist datalog"}

    assert_empty_database(test_db)


@pytest.mark.parametrize("should_fail", [False, True])
def test_upload_cleans_up_temporary_file(
    upload_test_client,
    monkeypatch,
    should_fail,
):
    captured_paths = []

    original_ingest = datalog_api.DatalogIngestionService.ingest

    def capture_ingest(self, file_path, filename):
        path = Path(file_path)

        assert path.exists()

        captured_paths.append(path)

        if should_fail:
            raise datalog_api.ValidationError("Simulated validation failure")

        return original_ingest(
            self,
            file_path,
            filename,
        )

    monkeypatch.setattr(
        datalog_api.DatalogIngestionService,
        "ingest",
        capture_ingest,
    )

    response = upload_test_client.post(
        "/api/logs/upload",
        files={
            "file": (
                "cleanup.csv",
                create_upload_csv(),
                "text/csv",
            )
        },
    )

    assert response.status_code == (422 if should_fail else 200)

    assert len(captured_paths) == 1

    assert not captured_paths[0].exists()


def test_public_demo_lists_only_public_datalogs(public_demo_client):
    client, public_id, _, _ = public_demo_client

    response = client.get("/api/logs")

    assert response.status_code == 200
    assert [log["id"] for log in response.json()] == [public_id]


@pytest.mark.parametrize(
    "suffix",
    ["", "/telemetry", "/metrics"],
)
def test_public_demo_can_read_public_data(public_demo_client, suffix):
    client, public_id, _, _ = public_demo_client

    response = client.get(f"/api/logs/{public_id}{suffix}")

    assert response.status_code == 200


@pytest.mark.parametrize(
    "suffix",
    ["", "/telemetry", "/metrics"],
)
def test_public_demo_cannot_read_private_data(public_demo_client, suffix):
    client, _, private_id, _ = public_demo_client

    response = client.get(f"/api/logs/{private_id}{suffix}")

    assert response.status_code == 404
    assert response.json() == {"detail": "Datalog not found"}


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Bearer invalid-token"},
    ],
)
def test_public_demo_rejects_mutations(public_demo_client, headers):
    client, public_id, private_id, token = public_demo_client

    upload = client.post(
        "/api/logs/upload",
        files={
            "file": (
                "test.csv",
                b"Time (sec),RPM\n0,3000\n",
                "text/csv",
            )
        },
        headers=headers,
    )

    assert upload.status_code == 403

    for datalog_id in (public_id, private_id):
        response = client.delete(
            f"/api/logs/{datalog_id}",
            headers=headers,
        )

        assert response.status_code == 403

    response = client.get(
        "/api/logs",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert len(response.json()) == 2


def test_admin_can_list_public_and_private_data(public_demo_client):
    client, public_id, private_id, token = public_demo_client

    response = client.get(
        "/api/logs",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200

    assert {log["id"] for log in response.json()} == {
        public_id,
        private_id,
    }


@pytest.mark.parametrize(
    "suffix",
    ["", "/telemetry", "/metrics"],
)
def test_admin_can_read_private_data(public_demo_client, suffix):
    client, _, private_id, token = public_demo_client

    response = client.get(
        f"/api/logs/{private_id}{suffix}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200


def test_admin_can_delete_private_data(public_demo_client):
    client, _, private_id, token = public_demo_client

    headers = {"Authorization": f"Bearer {token}"}

    response = client.delete(
        f"/api/logs/{private_id}",
        headers=headers,
    )

    assert response.status_code == 200

    response = client.get(
        f"/api/logs/{private_id}",
        headers=headers,
    )

    assert response.status_code == 404


def test_admin_upload_is_private_by_default(public_demo_client):
    client, _, _, token = public_demo_client

    headers = {"Authorization": f"Bearer {token}"}

    with open("data/sample/datalog57.csv", "rb") as file:
        response = client.post(
            "/api/logs/upload",
            files={
                "file": (
                    "datalog57.csv",
                    file,
                    "text/csv",
                )
            },
            headers=headers,
        )

    assert response.status_code == 200

    datalog_id = response.json()["id"]

    assert client.get(f"/api/logs/{datalog_id}").status_code == 404

    assert (
        client.get(
            f"/api/logs/{datalog_id}",
            headers=headers,
        ).status_code
        == 200
    )
