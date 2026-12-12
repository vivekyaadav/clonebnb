# ADR 0004 — Mocked login, real JWT verification

Status: accepted (P0)

## Decision
- Demo login (property service, P1) picks a seeded user and issues an HS256 JWT:
  `sub, name, roles[guest|host], iss=clonebnb, aud=clonebnb-api, iat, exp` (7 days).
- Every service verifies tokens locally with the shared secret through
  `shared.auth.build_auth_dependencies` → `get_optional_user`, `get_current_user` (401),
  `require_role(Role.HOST)` (403). No auth round-trip between services.
- Algorithm is pinned on decode (rejects `alg: none` / algorithm confusion); issuer,
  audience and expiry are required.
- Token accepted from `Authorization: Bearer` or the `clonebnb_token` cookie (EventSource
  for SSE and server components can't set headers).

## Consequences
Symmetric secret shared by all services is fine for a single trust domain demo; a real
system would use asymmetric keys (RS256/EdDSA) so only the issuer can sign.

## Update (P1): HttpOnly cookie
`POST /api/property/auth/demo-login` sets the JWT as an `HttpOnly; SameSite=Lax` cookie
(`Secure` behind HTTPS). All services sit behind one origin (the Caddy gateway), so the
browser sends it to every service automatically and JavaScript never handles the
token (XSS cannot steal it). SameSite=Lax blocks cross-site POSTs, which covers CSRF for
this demo. The token is also returned in the body for API clients and tests.
