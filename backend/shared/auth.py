"""Mocked auth with real JWTs.

The property service's demo login picks a seeded user and calls `issue_token`.
Every service verifies tokens locally with the shared HS256 secret via the
FastAPI dependencies below, so there is no auth round-trip between services.
"""

from datetime import timedelta
from enum import StrEnum
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from shared.config import BaseServiceSettings
from shared.db import utcnow

ALGORITHM = "HS256"
COOKIE_NAME = "clonebnb_token"


class Role(StrEnum):
    GUEST = "guest"
    HOST = "host"


class CurrentUser(BaseModel):
    id: str
    name: str
    roles: list[Role]

    def has_role(self, role: Role) -> bool:
        return role in self.roles


def issue_token(
    settings: BaseServiceSettings, *, user_id: str, name: str, roles: list[Role]
) -> str:
    now = utcnow()
    claims = {
        "sub": user_id,
        "name": name,
        "roles": [str(r) for r in roles],
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "iat": now,
        "exp": now + timedelta(seconds=settings.jwt_ttl_seconds),
    }
    return jwt.encode(claims, settings.jwt_secret, algorithm=ALGORITHM)


def decode_token(settings: BaseServiceSettings, token: str) -> CurrentUser:
    """Raises jwt.InvalidTokenError on a bad signature, expiry, issuer or audience."""
    claims = jwt.decode(
        token,
        settings.jwt_secret,
        algorithms=[ALGORITHM],  # pin the algorithm: never trust the token header
        issuer=settings.jwt_issuer,
        audience=settings.jwt_audience,
        options={"require": ["sub", "exp", "iss", "aud"]},
    )
    return CurrentUser(id=claims["sub"], name=claims.get("name", ""), roles=claims.get("roles", []))


_bearer = HTTPBearer(auto_error=False)


def build_auth_dependencies(get_settings):
    """Create the auth dependencies bound to a service's settings provider.

    Returns (get_optional_user, get_current_user, require_role). Tokens come from the
    `Authorization: Bearer` header, or the `clonebnb_token` cookie (needed by
    EventSource/SSE and server-side rendering, which cannot set headers).
    """

    def get_optional_user(
        request: Request,
        creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
        settings: Annotated[BaseServiceSettings, Depends(get_settings)],
    ) -> CurrentUser | None:
        token = creds.credentials if creds else request.cookies.get(COOKIE_NAME)
        if not token:
            return None
        try:
            return decode_token(settings, token)
        except jwt.InvalidTokenError:
            raise HTTPException(
                status.HTTP_401_UNAUTHORIZED,
                "Invalid or expired token",
                headers={"WWW-Authenticate": "Bearer"},
            ) from None

    def get_current_user(
        user: Annotated[CurrentUser | None, Depends(get_optional_user)],
    ) -> CurrentUser:
        if user is None:
            raise HTTPException(
                status.HTTP_401_UNAUTHORIZED,
                "Not authenticated",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return user

    def require_role(role: Role):
        def dependency(user: Annotated[CurrentUser, Depends(get_current_user)]) -> CurrentUser:
            if not user.has_role(role):
                raise HTTPException(status.HTTP_403_FORBIDDEN, f"Requires role '{role}'")
            return user

        return dependency

    return get_optional_user, get_current_user, require_role
