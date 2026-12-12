from datetime import timedelta

import jwt
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from shared.auth import COOKIE_NAME, Role, build_auth_dependencies, decode_token, issue_token
from shared.db import utcnow


def test_round_trip(settings):
    token = issue_token(settings, user_id="u1", name="Asha", roles=[Role.GUEST, Role.HOST])
    user = decode_token(settings, token)
    assert user.id == "u1" and user.name == "Asha"
    assert user.has_role(Role.HOST)


def test_rejects_wrong_secret_expired_and_alg_none(settings):
    token = issue_token(settings, user_id="u1", name="A", roles=[Role.GUEST])
    other = settings.model_copy(update={"jwt_secret": "y" * 40})
    with pytest.raises(jwt.InvalidSignatureError):
        decode_token(other, token)

    expired = jwt.encode(
        {
            "sub": "u1",
            "iss": settings.jwt_issuer,
            "aud": settings.jwt_audience,
            "exp": utcnow() - timedelta(seconds=1),
        },
        settings.jwt_secret,
        algorithm="HS256",
    )
    with pytest.raises(jwt.ExpiredSignatureError):
        decode_token(settings, expired)

    unsigned = jwt.encode(
        {
            "sub": "u1",
            "iss": settings.jwt_issuer,
            "aud": settings.jwt_audience,
            "exp": utcnow() + timedelta(hours=1),
        },
        key=None,
        algorithm="none",
    )
    with pytest.raises(jwt.InvalidTokenError):
        decode_token(settings, unsigned)


@pytest.fixture
def client(settings):
    get_optional, get_current, require_role = build_auth_dependencies(lambda: settings)
    app = FastAPI()

    @app.get("/me")
    def me(user=Depends(get_current)):
        return {"id": user.id}

    @app.get("/maybe")
    def maybe(user=Depends(get_optional)):
        return {"id": user.id if user else None}

    @app.get("/host-only")
    def host_only(user=Depends(require_role(Role.HOST))):
        return {"ok": True}

    return TestClient(app)


def test_dependencies(client, settings):
    guest = issue_token(settings, user_id="g", name="G", roles=[Role.GUEST])
    host = issue_token(settings, user_id="h", name="H", roles=[Role.GUEST, Role.HOST])

    assert client.get("/me").status_code == 401
    assert client.get("/me", headers={"Authorization": "Bearer junk"}).status_code == 401
    assert client.get("/me", headers={"Authorization": f"Bearer {guest}"}).json() == {"id": "g"}
    assert client.get("/maybe").json() == {"id": None}

    client.cookies.set(COOKIE_NAME, guest)
    assert client.get("/me").json() == {"id": "g"}
    client.cookies.clear()

    assert client.get("/host-only", headers={"Authorization": f"Bearer {guest}"}).status_code == 403
    assert client.get("/host-only", headers={"Authorization": f"Bearer {host}"}).status_code == 200
