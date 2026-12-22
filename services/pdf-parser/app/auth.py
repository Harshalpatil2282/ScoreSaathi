import hmac
from fastapi import Header, HTTPException, status
from app.config import settings


def verify_service_token(x_service_token: str | None = Header(default=None, alias="X-Service-Token")) -> None:
    """Authenticate internal requests from the Node.js Express backend."""
    expected = settings.service_token.strip()

    if not expected:
        if settings.environment == "production":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Parser service authentication is not configured.",
            )
        if settings.allow_insecure_dev_no_token:
            return
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing service token configuration.",
        )

    if not x_service_token or not hmac.compare_digest(x_service_token.strip(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal service token.",
        )
