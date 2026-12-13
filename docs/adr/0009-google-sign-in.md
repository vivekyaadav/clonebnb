# ADR 0009: Sign in with Google

## Context
Auth started as a demo login (ADR 0004): pick a seeded user and get a signed JWT cookie.
Real visitors should also be able to sign in with their own account, as on Airbnb, while
the demo accounts stay available for reviewers.

## Decision
- **Server-side authorization code flow with PKCE, in the property service** (it owns
  users). No OAuth library: the flow is two redirects and one token request (httpx).
  - `GET /auth/google/start` creates `state` (CSRF), `nonce` and a PKCE verifier and keeps
    them in a 10-minute signed JWT in an HttpOnly cookie scoped to the callback path, so no
    server-side session store is needed.
  - `GET /auth/google/callback` checks `state`, exchanges the code (with the client secret
    and PKCE verifier), and checks the ID token's `iss`, `aud`, `exp`, `nonce` and
    `email_verified`. The token comes straight from Google's token endpoint over TLS,
    which OpenID Connect Core §3.1.3.7 accepts instead of a signature check.
  - The redirect URI is built from the request, so localhost and the public host both
    work; Google rejects any URI not registered for the client.
  - `next` must be a local path (no open redirect).
- **One session format.** A successful sign-in calls the same `start_session` as the demo
  login, so every other service keeps verifying the same JWT cookie.
- **Accounts.** Matched by Google `sub`, else linked by verified email, else created as a
  guest. Creating or linking emits `user.upserted` (notification recipients).
- **Demo login is restricted to seeded accounts** (`google_sub IS NULL`): the picker never
  lists real accounts, and demo-login refuses them.
- Off unless `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set; `/auth/providers`
  tells the login modal whether to show the button.

## Consequences
- Real email addresses are stored for Google users; they are never returned by the public
  user schema.
- New Google users are guests. Becoming a host is out of scope for the demo.
