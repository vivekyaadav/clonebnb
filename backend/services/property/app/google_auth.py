"""Sign in with Google (OAuth 2.0 authorization code flow + OpenID Connect).

    browser ──GET /auth/google/start?next=/rooms/…──▶ property
            ◀── 302 accounts.google.com (state, PKCE challenge, nonce) + oauth cookie
    browser ──consent at Google──▶ 302 /auth/google/callback?code&state
    property ──POST oauth2.googleapis.com/token (code, secret, PKCE verifier)──▶ Google
             ◀── id_token
    property: check id_token claims → find/link/create the user → same JWT session
              cookie as the demo login → 302 back to `next`

- `state` (CSRF), the PKCE verifier and the OIDC `nonce` live in a short-lived,
  HttpOnly cookie that is itself a signed JWT, so the server stays stateless.
- The id_token comes straight from Google's token endpoint over TLS, which OpenID
  Connect Core §3.1.3.7 accepts in place of checking its signature; we still check
  issuer, audience, expiry, nonce and that the email is verified.
- Users are matched by Google id, then by verified email (links a seeded account
  with the same address), else created as guests. Creating or linking emits
  `user.upserted`, so the notification service learns the name and email.
"""

import base64
import hashlib
import logging
import secrets
import time
from datetime import timedelta
from typing import Annotated
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import select

from shared.db import Database, utcnow
from shared.deps import get_db
from shared.ids import new_id

from . import models as m
from .events import emit_user_event
from .routes import cookie_secure, start_session
from .settings import API_PREFIX, Settings, get_settings

log = logging.getLogger(__name__)

router = APIRouter(prefix=API_PREFIX, tags=["auth"])

AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
ISSUERS = {"accounts.google.com", "https://accounts.google.com"}
FLOW_COOKIE = "clonebnb_oauth"
FLOW_TTL = timedelta(minutes=10)
CALLBACK_PATH = f"{API_PREFIX}/auth/google/callback"


class GoogleLoginError(Exception):
    pass


def get_google_transport() -> httpx.BaseTransport | None:
    """Real network by default; tests override this with an httpx.MockTransport.

    IPv4 only (binding to 0.0.0.0): Google's endpoints also resolve to IPv6 addresses,
    and on a host without an IPv6 route a connection attempt there fails with "Network
    is unreachable". One retry covers a dropped connection.
    """
    return httpx.HTTPTransport(local_address="0.0.0.0", retries=1)


def _safe_next(next_url: str | None) -> str:
    """Only same-site paths: '/x' yes, '//evil.com' or 'https://evil.com' no (open redirect)."""
    if next_url and next_url.startswith("/") and not next_url.startswith(("//", "/\\")):
        return next_url
    return "/"


def _redirect_uri(request: Request) -> str:
    """Built from the request (scheme from Cloudflare/Caddy's forwarded headers), so the
    public site and localhost both work. Google only accepts URIs registered for the
    client, so a forged Host header can't send the code elsewhere."""
    return f"{request.url.scheme}://{request.url.netloc}{CALLBACK_PATH}"


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


@router.get("/auth/providers")
def providers(settings: Annotated[Settings, Depends(get_settings)]) -> dict[str, bool]:
    """Which sign-in buttons the login modal should show."""
    return {"google": settings.google_enabled, "demo": True}


@router.get("/auth/google/start")
def google_start(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    next_url: Annotated[str | None, Query(alias="next")] = None,
):
    if not settings.google_enabled:
        return RedirectResponse("/?login_error=google_disabled", status_code=302)
    state, nonce, verifier = (secrets.token_urlsafe(32) for _ in range(3))
    challenge = _b64url(hashlib.sha256(verifier.encode()).digest())
    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": _redirect_uri(request),
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "nonce": nonce,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    flow = jwt.encode(
        {
            "state": state,
            "nonce": nonce,
            "verifier": verifier,
            "next": _safe_next(next_url),
            "exp": utcnow() + FLOW_TTL,
        },
        settings.jwt_secret,
        algorithm="HS256",
    )
    response = RedirectResponse(f"{AUTHORIZE_URL}?{urlencode(params)}", status_code=302)
    # Lax: the cookie must come back on Google's top-level redirect to our callback.
    response.set_cookie(
        FLOW_COOKIE,
        flow,
        max_age=int(FLOW_TTL.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=cookie_secure(request, settings),
        path=CALLBACK_PATH,
    )
    return response


def _exchange_code(
    settings: Settings, request: Request, code: str, verifier: str, transport
) -> dict:
    """Code → tokens at Google's token endpoint; returns the id_token claims."""
    with httpx.Client(transport=transport, timeout=10) as client:
        r = client.post(
            TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": _redirect_uri(request),
                "grant_type": "authorization_code",
                "code_verifier": verifier,
            },
        )
    body = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
    if r.status_code != 200 or "id_token" not in body:
        # Google's error code/description name the problem (e.g. invalid_client,
        # redirect_uri_mismatch, invalid_grant) and contain no secrets.
        detail = f"{body.get('error')} {body.get('error_description', '')}".strip()
        raise GoogleLoginError(f"token endpoint returned {r.status_code}: {detail}")
    # Received directly from Google over TLS: signature check not required (see module doc).
    return jwt.decode(body["id_token"], options={"verify_signature": False})


def _check_claims(claims: dict, settings: Settings, nonce: str) -> None:
    if claims.get("iss") not in ISSUERS:
        raise GoogleLoginError("wrong issuer")
    aud = claims.get("aud")
    if aud != settings.google_client_id and settings.google_client_id not in (aud or []):
        raise GoogleLoginError("wrong audience")
    if int(claims.get("exp", 0)) < time.time():
        raise GoogleLoginError("expired id_token")
    if not secrets.compare_digest(str(claims.get("nonce", "")), nonce):
        raise GoogleLoginError("nonce mismatch")
    if not claims.get("sub") or not claims.get("email") or claims.get("email_verified") is not True:
        raise GoogleLoginError("no verified email")


def _upsert_user(db: Database, claims: dict) -> m.User:
    """Find by Google id, else link by verified email, else create a guest."""
    email = claims["email"].lower()
    with db.write() as session:
        user = session.scalar(select(m.User).where(m.User.google_sub == claims["sub"]))
        if user is None:
            user = session.scalar(select(m.User).where(m.User.email == email))
            if user is None:
                user = m.User(
                    id=new_id(),
                    name=(claims.get("name") or email.split("@")[0])[:100],
                    email=email,
                    avatar_url=claims.get("picture"),
                    is_host=False,
                    is_superhost=False,
                )
                session.add(user)
            user.google_sub = claims["sub"]
            session.flush()
            emit_user_event(session, user)
        session.expunge(user)
        return user


@router.get("/auth/google/callback")
def google_callback(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    db: Annotated[Database, Depends(get_db)],
    transport: Annotated[httpx.BaseTransport | None, Depends(get_google_transport)],
    code: str | None = None,
    state: str | None = None,
):
    fail = RedirectResponse("/?login_error=google", status_code=302)
    fail.delete_cookie(FLOW_COOKIE, path=CALLBACK_PATH)
    try:
        flow = jwt.decode(
            request.cookies.get(FLOW_COOKIE, ""), settings.jwt_secret, algorithms=["HS256"]
        )
    except jwt.InvalidTokenError as e:
        # no/expired flow cookie: not a flow we started (or the cookie was not sent back)
        log.warning(
            "google sign-in failed: flow cookie %s (%s)",
            "missing" if FLOW_COOKIE not in request.cookies else "invalid",
            type(e).__name__,
        )
        return fail
    if not code or not state or not secrets.compare_digest(state, flow["state"]):
        # user cancelled at Google, or a forged callback (CSRF)
        log.warning(
            "google sign-in failed: %s",
            request.query_params.get("error") or ("no code" if not code else "state mismatch"),
        )
        return fail
    try:
        claims = _exchange_code(settings, request, code, flow["verifier"], transport)
        _check_claims(claims, settings, flow["nonce"])
    except (GoogleLoginError, httpx.HTTPError, jwt.InvalidTokenError, ValueError) as e:
        log.warning("google sign-in failed: %s: %s", type(e).__name__, e)
        return fail
    user = _upsert_user(db, claims)
    response = RedirectResponse(_safe_next(flow.get("next")), status_code=302)
    response.delete_cookie(FLOW_COOKIE, path=CALLBACK_PATH)
    start_session(response, request, settings, user)
    return response
