# clonebnb

A full-stack Airbnb-style booking platform (SDE Fullstack assignment).
**clonebnb — demo project, not affiliated with Airbnb.**

Stack: Next.js (TypeScript) · FastAPI · SQLite (database per service) · Kafka · Elasticsearch ·
Garage (S3) · imgproxy · Caddy · Docker Compose.

> Work in progress: this README is completed in phase P6 (architecture, ERD, API overview, assumptions).

## Quick start

Requirements: Docker with Compose v2, GNU make, openssl. Elasticsearch needs
`sysctl -w vm.max_map_count=262144` on the host.

```bash
make up            # generates .env with random secrets on first run, builds, starts, waits for health
make seed          # demo data
make test          # backend lint + pytest (incl. Kafka integration) and frontend lint + typecheck
make up PROFILE=full   # same stack with a 3-node Elasticsearch cluster
make help          # all commands
```

- App: http://localhost:8080  · API docs: `/api/property/docs`, `/api/booking/docs`, `/api/search/docs`, `/api/notifications/docs`
- Mailpit (mock email): http://localhost:8025
- Opening the dev site from another machine (e.g. `http://<vm-ip>:8080`)? Set `DEV_HOST=<vm-ip>`
  in `.env` so the Next.js dev server serves its assets to that host.
- Log in from the user menu: auth is mocked, so you just pick a seeded host or guest.

## Layout

```
frontend/                 Next.js App Router + Tailwind
backend/shared/           auth (JWT), SQLite/SQLAlchemy setup, event envelope, outbox relay
backend/services/         property, booking, search, search_ingestion, notification
backend/seed/             demo data (each service seeds only its own DB)
infra/                    docker-compose.yml, Caddyfile, Garage config, scripts
docs/adr/                 architecture decision records
```
