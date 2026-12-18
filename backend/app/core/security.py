from secrets import compare_digest
from typing import Annotated

from fastapi import Depends, HTTPException
from fastapi.security import (
    HTTPAuthorizationCredentials,
    HTTPBearer,
)

from backend.app.core.config import Settings, get_settings

bearer_scheme = HTTPBearer(auto_error=False)


def is_admin(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
    settings: Annotated[Settings, Depends(get_settings)],
) -> bool:
    """Determine whether the request has administrative access."""

    if settings.app_env != "production" and not settings.public_demo_mode:
        return True

    if credentials is None or settings.admin_api_token is None:
        return False

    return compare_digest(
        credentials.credentials.encode("utf-8"),
        settings.admin_api_token.get_secret_value().encode("utf-8"),
    )


def require_admin(
    authorized: Annotated[bool, Depends(is_admin)],
) -> None:
    """Reject requests without administrative authorization."""

    if not authorized:
        raise HTTPException(
            status_code=403,
            detail="Administrative access required",
        )
