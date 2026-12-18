from threading import Lock
from time import monotonic

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send


class TokenBucket:
    """Thread-safe, bounded token bucket rate limiter."""

    def __init__(self, rate: float, capacity: int) -> None:
        if rate <= 0 or capacity <= 0:
            raise ValueError("Rate and capacity must be positive")

        self.rate = rate
        self.capacity = capacity
        self._tokens = float(capacity)
        self._updated_at = monotonic()
        self._lock = Lock()

    def allow(self) -> bool:
        """Consume one token if available."""

        with self._lock:
            now = monotonic()
            elapsed = now - self._updated_at

            self._tokens = min(
                self.capacity,
                self._tokens + elapsed * self.rate,
            )

            self._updated_at = now

            if self._tokens < 1:
                return False

            self._tokens -= 1
            return True


class RateLimitMiddleware:
    """Apply a global rate limit to API requests."""

    def __init__(
        self,
        app: ASGIApp,
        rate: float = 20,
        capacity: int = 40,
    ) -> None:
        self.app = app
        self.bucket = TokenBucket(rate, capacity)

    async def __call__(
        self,
        scope: Scope,
        receive: Receive,
        send: Send,
    ) -> None:
        if (
            scope["type"] == "http"
            and scope["path"].startswith("/api/")
            and not self.bucket.allow()
        ):
            response = JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please try again shortly."},
                headers={
                    "Retry-After": "1",
                    "Cache-Control": "no-store",
                },
            )

            await response(scope, receive, send)
            return

        await self.app(scope, receive, send)
