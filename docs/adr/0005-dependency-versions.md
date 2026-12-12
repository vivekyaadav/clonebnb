# ADR 0005 — Pinned versions (checked 2026-12-12)

All versions were taken from the registries (PyPI, npm, Docker Hub) on 2026-12-12 and pinned exactly.

| Component | Version | Note |
|---|---|---|
| Python image | `python:3.15.3-slim-trixie` | all compiled deps ship cp315 wheels; stdlib `uuid.uuid7()` |
| FastAPI / Uvicorn | 0.168.0 / 0.56.0 | |
| SQLAlchemy / Alembic | 2.1.10 / 1.20.1 | |
| Pydantic / pydantic-settings | 2.14.4 / 2.16.4 | |
| PyJWT | 2.15.1 | |
| aiokafka | 0.15.0 | |
| httpx / anyio | 0.29.0 / 4.16.0 | |
| pytest / pytest-asyncio / ruff / httpx2 | 9.2.0 / 1.5.0 / 0.17.7 / 2.18.1 | dev only |
| Node image | `node:26.15.0-alpine` | current LTS |
| Next.js / React | 16.5.1 / 19.3.1 | scaffolded by create-next-app 16.5.1 |
| TypeScript | 5.9.3 | Next's template targets TS 5; TS 7 (native) not adopted yet |
| Tailwind CSS | 4.3.3 | as selected by create-next-app |
| Caddy | `caddy:2.11.9-alpine` | |
| Kafka | `apache/kafka:4.4.0` | KRaft, single broker |
| Elasticsearch | `elasticsearch:9.5.7` | |
| Garage | `dxflrs/garage:v2.6.0` | replaces MinIO (archived upstream) |
| imgproxy | `darthsim/imgproxy:v4.0.27` | |
| Mailpit | `axllent/mailpit:v1.35.0` | |
| cloudflared | `cloudflare/cloudflared:2026.12.0` | |

Frontend packages are pinned exactly in `package.json` (`.npmrc save-exact=true`) and locked in `package-lock.json`.
Python: exact top-level pins in `backend/requirements*.txt`, full transitive set in `backend/requirements.lock`.
