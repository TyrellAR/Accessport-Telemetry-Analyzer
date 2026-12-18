import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.app.core import rate_limit
from backend.app.core.rate_limit import (
    RateLimitMiddleware,
    TokenBucket,
)


@pytest.fixture
def clock(monkeypatch):
    current_time = [100.0]

    monkeypatch.setattr(
        rate_limit,
        "monotonic",
        lambda: current_time[0],
    )

    return current_time


def test_bucket_allows_initial_capacity(clock):
    bucket = TokenBucket(rate=20, capacity=40)

    assert all(bucket.allow() for _ in range(40))
    assert bucket.allow() is False


def test_bucket_refills_over_time(clock):
    bucket = TokenBucket(rate=2, capacity=2)

    assert bucket.allow()
    assert bucket.allow()
    assert bucket.allow() is False

    clock[0] += 0.5

    assert bucket.allow()
    assert bucket.allow() is False


def test_bucket_does_not_exceed_capacity(clock):
    bucket = TokenBucket(rate=20, capacity=40)

    clock[0] += 100

    assert all(bucket.allow() for _ in range(40))
    assert bucket.allow() is False


@pytest.mark.parametrize(
    ("rate", "capacity"),
    [(0, 40), (-1, 40), (20, 0), (20, -1)],
)
def test_invalid_bucket_configuration(rate, capacity):
    with pytest.raises(ValueError):
        TokenBucket(rate=rate, capacity=capacity)


def test_middleware_rejects_excess_requests(clock):
    app = FastAPI()

    app.add_middleware(
        RateLimitMiddleware,
        rate=2,
        capacity=2,
    )

    @app.get("/api/test")
    def api_endpoint():
        return {"status": "ok"}

    @app.get("/health")
    def health():
        return {"status": "healthy"}

    @app.get("/ready")
    def ready():
        return {"status": "ready"}

    with TestClient(app) as client:
        assert client.get("/api/test").status_code == 200
        assert client.get("/api/test").status_code == 200

        response = client.get("/api/test")

        assert response.status_code == 429
        assert response.headers["Retry-After"] == "1"
        assert response.headers["Cache-Control"] == "no-store"

        assert client.get("/health").status_code == 200
        assert client.get("/ready").status_code == 200

        clock[0] += 0.5

        assert client.get("/api/test").status_code == 200
