import pytest
from pydantic import ValidationError

from backend.app.database.models import TelemetrySampleModel
from backend.app.schemas.datalog import (
    TelemetryPageResponse,
    TelemetrySampleResponse,
)


def test_telemetry_page_response_empty():
    """Verify an empty telemetry page is valid."""

    page = TelemetryPageResponse(
        samples=[],
        total=0,
        limit=100,
        offset=0,
    )

    assert page.samples == []
    assert page.total == 0
    assert page.limit == 100
    assert page.offset == 0


def test_telemetry_page_response_with_samples():
    """Verify nested telemetry samples are validated correctly."""

    sample = TelemetrySampleModel(
        timestamp=0.055,
        rpm=1500.0,
        boost=-8.5,
    )

    page = TelemetryPageResponse(
        samples=[sample],
        total=250,
        limit=100,
        offset=0,
    )

    assert len(page.samples) == 1
    assert isinstance(page.samples[0], TelemetrySampleResponse)

    assert page.samples[0].timestamp == 0.055
    assert page.samples[0].rpm == 1500.0
    assert page.samples[0].boost == -8.5

    assert page.total == 250
    assert page.limit == 100
    assert page.offset == 0


def test_telemetry_page_response_invalid_total():
    """Verify negative sample counts are rejected."""

    with pytest.raises(ValidationError):
        TelemetryPageResponse(
            samples=[],
            total=-1,
            limit=100,
            offset=0,
        )


@pytest.mark.parametrize("limit", [-1, 0, 1001])
def test_telemetry_page_response_invalid_limit(limit):
    """Verify page sizes outside the valid range are rejected."""

    with pytest.raises(ValidationError):
        TelemetryPageResponse(
            samples=[],
            total=0,
            limit=limit,
            offset=0,
        )


def test_telemetry_page_response_invalid_offset():
    """Verify negative offsets are rejected."""

    with pytest.raises(ValidationError):
        TelemetryPageResponse(
            samples=[],
            total=0,
            limit=100,
            offset=-1,
        )


@pytest.mark.parametrize("limit", [1, 100, 1000])
def test_telemetry_page_response_valid_limit(limit):
    """Verify valid page sizes are accepted."""

    page = TelemetryPageResponse(
        samples=[],
        total=0,
        limit=limit,
        offset=0,
    )

    assert page.limit == limit
