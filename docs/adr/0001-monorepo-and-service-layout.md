# ADR 0001 — Monorepo, one backend image, gateway path prefixes

Status: accepted (P0)

## Context
Five Python services plus a Next.js frontend must be built, run and explained by one
person before a fixed deadline. Cross-cutting concerns (auth, SQLite setup, events,
outbox) must behave identically everywhere.

## Decision
- One repo: `frontend/`, `backend/{services,shared,seed}`, `infra/`, `docs/`.
- `backend/shared` is a plain Python package imported by every service (on `PYTHONPATH`),
  not a published library — no version skew between services is possible.
- **One backend Docker image** (`backend/Dockerfile`, targets `runtime` and `dev`);
  compose picks the command per service. All services share one pinned dependency set
  (`requirements.txt` exact top-level pins + `requirements.lock` full transitive freeze).
- Each service serves under its own prefix (`/api/property`, `/api/booking`, `/api/search`,
  `/api/notifications`) and Caddy routes on that same prefix without rewriting, so a URL
  is identical inside and outside the gateway, including `/docs`.
- Compose profiles: `dev` (single-node ES), `full` (3-node ES), `tunnel` (cloudflared),
  `test` (test runner). Both ES topologies answer on the DNS alias `elasticsearch`.
- Services own their DB file in their own named volume; migrations run at container start.

## Consequences
+ One build, fast rebuilds (dependency layer cached), one lock to audit.
− Services cannot pick different library versions (not needed here).
− Each service image carries every service's code (a few KB; irrelevant).
