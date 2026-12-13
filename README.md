# clonebnb

A full-stack Airbnb-style stay booking platform, built for an SDE Fullstack assignment.
**clonebnb — demo project, not affiliated with Airbnb.** It uses its own logo, an open font
(Inter), an open-source icon set and CC0 photos (see [docs/CREDITS.md](docs/CREDITS.md)).

- **Live:** https://clonebnb.viveklabs.in
- **Repo:** https://github.com/vivekyaadav/clonebnb

Log in from the user menu (top right): **Continue with Google**, or pick any seeded guest or
host as a demo account.
To try a failed payment, use a card number ending in `0002`; any other number is accepted.

## Features

- **Home:** Airbnb's current layout. Homes / Experiences / Services tabs and a large
  Where / When / Who bar (a white card slides to the active part) that collapses into the
  compact pill on scroll. Below are destination rows ("Popular homes in Maharashtra ›")
  that scroll sideways.
- **All tab:** homes, experiences and services mixed on one page (home rows by
  destination alternate with experience and service rows).
- **Experiences and services:** 24 experiences and 16 services across India, with a
  category bar that starts with "All" (rows per category) and a detail page each. This is
  a browse-only catalogue; only homes can be booked (ADR 0011).
- **Explore and search:** category row, sticky search pill that expands into where / dates
  (two-month range picker) / guests, and a filters modal (price histogram + range,
  type of place, rooms and beds, amenities, superhost). Listing cards have a swipeable photo
  carousel (touch, trackpad or hover arrows), heart and rating. Results use infinite scroll and sit beside a map with price
  pins and "search as I move the map".
- **Listing page:** 1 + 4 photo grid with a show-all modal, host and superhost badge,
  amenities, a sticky reserve card (date picker, guests, live price breakdown), reviews
  with sub-ratings, and a map.
- **Booking:** checkout with a mock payment and a confirmation page. Double booking is
  impossible: 50 concurrent requests for the same dates give exactly 1 success and 49 × 409.
- **Trips:** upcoming, past and cancelled stays; cancel a stay; write a review after a
  completed stay.
- **Wishlists:** save from any heart and create or rename wishlists.
- **Host dashboard:** my listings and their bookings; create, edit and delete listings
  with direct-to-storage photo upload.
- **Notifications:** a live bell and toasts (Server-Sent Events) plus mock email (Mailpit)
  for bookings, cancellations and reviews.
- **Sign in with Google** (OAuth 2.0 authorization code + PKCE, OpenID Connect) next to the
  demo accounts. A new Google account becomes a guest.
- **Monitoring:** Prometheus metrics from every service, the gateway, Kafka and
  Elasticsearch, with a provisioned Grafana dashboard (traffic, latency, errors, booking
  outcomes and lock retries, outbox backlog, consumer lag, cluster health).
- **Look and feel:** dark mode (follows the system, or toggle it), responsive layouts for
  desktop, tablet and phone with a bottom tab bar, and "Coming soon" pages for messages and
  identity verification.

## Tech stack

| Layer | Choice (pinned versions) |
|---|---|
| Frontend | Next.js 16.5 (App Router, TypeScript), React 19.3, Tailwind CSS 4.3, TanStack Query 5, react-day-picker 10, MapLibre GL 6 (OpenFreeMap tiles), next-themes |
| Backend | Python 3.15, FastAPI 0.168, SQLAlchemy 2.1 + Alembic, Pydantic 2, aiokafka, httpx |
| Data | SQLite (WAL), one database per service; Elasticsearch 9.5 for search |
| Messaging | Kafka 4.4 (KRaft, single broker), transactional outbox |
| Media | Garage v2.6 (S3-compatible, private bucket), imgproxy v4, Cloudflare CDN |
| Edge / ops | Caddy 2.11 gateway, Cloudflare Tunnel, Mailpit, Docker Compose |
| Monitoring | Prometheus 3.17, Grafana 13.3, elasticsearch-exporter, kafka-exporter, prometheus-client |

Every dependency and image is pinned to an exact version (ADR 0005).

## Architecture

```
Browser (Next.js) → Cloudflare (CDN + Tunnel) → Caddy gateway
  ├─ /                    Next.js server
  ├─ /api/property        property-service   FastAPI + properties.db    users, listings, photos, reviews, wishlists, demo auth
  ├─ /api/booking         booking-service    FastAPI + bookings.db      availability, quotes, bookings (optimistic locking), payments, trips
  ├─ /api/search          search-service     FastAPI over Elasticsearch text, filters, dates, geo bbox, search_after paging
  └─ /api/notifications   notification-svc   FastAPI + notifications.db in-app notifications, SSE stream, email to Mailpit
property/booking ──outbox relay──▶ Kafka (property-events, booking-events, *.dlq) ──▶ booking, property, notification, search-ingestion → ES
Images: browser ──presigned PUT──▶ Garage ; img host /<preset>/<key> → Cloudflare cache → imgproxy → Garage
```

- **Database per service.** A service reads and writes only its own SQLite file; there are
  no cross-database joins. Data another service needs arrives as an event (event-carried
  state transfer). For example, booking-service keeps a `listing_snapshot` of price and
  rules from `listing.*` events.
- **Transactional outbox.** A domain change and its event are written in one SQLite
  transaction, and a relay publishes them to Kafka. Delivery is at least once, so every
  consumer is idempotent (a `processed_events` table, or version guards in Elasticsearch),
  and failed messages go to a `.dlq` topic.
- **Search is a read model,** rebuilt from the event log. If Elasticsearch starts empty,
  the ingestion worker replays the topics from the beginning.

Details: [docs/architecture.md](docs/architecture.md) (diagram, events, flows) and the
decision records in [docs/adr/](docs/adr/):

| ADR | Topic |
|---|---|
| [0001](docs/adr/0001-monorepo-and-service-layout.md) | Monorepo and service layout |
| [0002](docs/adr/0002-sqlite-configuration.md) | SQLite configuration (WAL, busy_timeout, foreign keys) |
| [0003](docs/adr/0003-transactional-outbox.md) | Transactional outbox and relay |
| [0004](docs/adr/0004-auth-mock-jwt.md) | Mock auth with JWT cookies |
| [0005](docs/adr/0005-dependency-versions.md) | Dependency versions |
| [0006](docs/adr/0006-images-garage-imgproxy.md) | Images: Garage, imgproxy, CDN, uploads |
| [0007](docs/adr/0007-booking-optimistic-locking.md) | Booking with optimistic locking |
| [0008](docs/adr/0008-search-index-and-ingestion.md) | Search index and ingestion |
| [0009](docs/adr/0009-google-sign-in.md) | Sign in with Google |
| [0010](docs/adr/0010-observability.md) | Metrics and dashboards (Prometheus, Grafana) |

### Booking algorithm (no double booking)

1. Read `listing_calendar.version` (v) and the price from `listing_snapshot`.
2. Validate: no `booked_nights` rows in `[check_in, check_out)`, guests ≤ max, nights ≥
   minimum, dates in the future.
3. `BEGIN IMMEDIATE`; insert the booking, one `booked_nights` row per night, the payment and
   an outbox `booking.confirmed`.
4. `UPDATE listing_calendar SET version = v+1 WHERE listing_id = ? AND version = v`. If 0
   rows changed, roll back and retry (up to 3 times), then return **409 "Those dates were
   just booked"**.
5. Commit. A primary-key clash on `booked_nights (listing_id, night)` is also a 409. A
   repeated `idempotency_key` returns the existing booking.
6. Cancel deletes the nights, bumps the calendar version and emits `booking.cancelled`.
7. A scheduler marks stays `completed` after checkout and emits `booking.completed`, which
   unlocks reviews.

Proof: `backend/services/booking/tests/test_concurrency.py` fires 50 concurrent requests for
the same dates and asserts exactly 1 × 201 and 49 × 409. To run the same demo against a
running stack:
`docker run --rm --network clonebnb_default -v $PWD/backend/scripts:/s:ro clonebnb-backend:test python /s/concurrency_demo.py http://gateway`

## Database schema

Full ERD with every column: [docs/erd.md](docs/erd.md) (Mermaid). In short:

- **properties.db:** `users`, `listings` (with `version` for edit conflicts and a soft
  delete), `listing_photos`, `amenities` / `listing_amenities`,
  `categories` / `listing_categories`, `reviews` (one per stay, six sub-ratings),
  `review_eligibility`, `wishlists` / `wishlist_items`, `offerings` / `offering_photos`
  (experiences and services, a browse-only catalogue), `outbox`, `processed_events`.
- **bookings.db:** `listing_snapshot` (replica), `listing_calendar` (the optimistic-lock
  row), `bookings` (price frozen at booking time; status
  pending | confirmed | cancelled | completed), `booked_nights` (PK `(listing_id, night)`,
  the database-level overlap guard), `payments` (mock), `outbox`, `processed_events`.
- **notifications.db:** `notifications`, `recipients` (names and emails from
  `user.upserted`), `processed_events`.
- **Elasticsearch `listings_v1`** behind alias `listings`: text, keyword, `geo_point`, and
  `unavailable` as a `date_range` array.

IDs are UUIDv7. Money is integer paise. Stay dates are half-open `[check_in, check_out)`.

## API overview

Every API goes through the gateway on the same origin, under `/api/<service>`. Interactive
OpenAPI docs are at `/api/property/docs`, `/api/booking/docs`, `/api/search/docs` and
`/api/notifications/docs`. The full contract is in [docs/api.md](docs/api.md).

| Service | Main endpoints |
|---|---|
| property | `GET /auth/providers`, `GET /auth/google/start`, `GET /auth/google/callback`, `GET /auth/demo-users`, `POST /auth/demo-login`, `GET /auth/me` · `GET /categories`, `/amenities`, `/listings`, `/listings/{id}`, `/listings/{id}/reviews` · host: `GET/POST /host/listings`, `GET/PUT/DELETE /host/listings/{id}` (PUT needs `version`; a stale one gives 409), `POST /uploads/presign` · `GET /reviews/pending`, `POST /reviews` · `GET/POST /wishlists`, `GET/PATCH/DELETE /wishlists/{id}`, `PUT/DELETE /wishlists/{id}/items/{listing_id}` |
| booking | `GET /listings/{id}/availability`, `POST /quotes`, `POST /bookings` (idempotent; 409 on conflict; 402 on a declined card), `GET /bookings/{id}`, `POST /bookings/{id}/cancel`, `GET /trips`, `GET /host/bookings` |
| search | `GET /listings?q&check_in&check_out&guests&min_price&max_price&property_type&room_type&amenities&category&bedrooms&beds&bathrooms&superhost&bbox&sort&cursor&limit` → `{items, next_cursor, total}` · `GET /price-histogram` |
| notifications | `GET /` (paged, with `unread_count`), `POST /{id}/read`, `POST /read-all`, `GET /stream` (SSE) |

## Run it locally

Requirements: Docker with Compose v2, GNU make and openssl. Elasticsearch needs
`sudo sysctl -w vm.max_map_count=262144` on the host.

```bash
git clone https://github.com/vivekyaadav/clonebnb && cd clonebnb
make up              # first run writes .env with random secrets, builds, starts, waits until healthy
make seed            # demo data: 46 users, 90 homes in India, 898 reviews, past + upcoming stays,
                     # 24 experiences, 16 services
open http://localhost:8080
```

| Command | What it does |
|---|---|
| `make up` | Start the `dev` profile (single-node Elasticsearch); about 3.5 GB RAM (monitoring included) |
| `make up PROFILE=full` | Same, with a 3-node Elasticsearch cluster (512 MB heap each, 1 primary + 2 replicas); about 4.5 GB RAM |
| `make up FRONTEND=dev` | `next dev` with hot reload instead of the production build |
| `make seed` | Seed every service's database (each service seeds only its own) |
| `make test` | Backend lint (ruff) + pytest, including Kafka integration; frontend ESLint + TypeScript |
| `make deploy` | `make up` + Cloudflare Tunnel (needs `CLOUDFLARE_TUNNEL_TOKEN` and `PUBLIC_IMG_BASE` in `.env`) |
| `make reset-data` | Wipe the databases, Kafka and Elasticsearch (photos are kept), then start and seed again (asks first) |
| `make down` / `make clean` | Stop, keeping data / stop and delete all data (asks first) |
| `make help` | List all commands |

- Mailpit (mock email inbox): http://localhost:8025
- Grafana: http://localhost:3001 (user `admin`, password `GRAFANA_ADMIN_PASSWORD` in
  `.env`). Prometheus and every `/metrics` endpoint stay inside the Docker network.
- If you open the dev frontend from another machine, set `DEV_HOST=<vm-ip>` in `.env`.
- The Elasticsearch integration tests run when `ELASTICSEARCH_URL` points at a live
  cluster (see the header of `services/search/tests/test_integration_es.py`).

### Deployment

The public site runs on one Ubuntu VM with `make deploy PROFILE=full`. `cloudflared`
connects `clonebnb.viveklabs.in` to the Caddy gateway and `clonebnb-img.viveklabs.in` to
imgproxy, whose responses Cloudflare caches for a year. No inbound port is opened, and
session cookies are `HttpOnly; Secure; SameSite=Lax`.

## Assumptions and simplifications

- **Auth:** Google sign-in (ADR 0009) or a demo account (ADR 0004). Both issue the same
  signed JWT in an HttpOnly cookie with guest or host roles; there are no passwords. Google
  sign-in is enabled only when `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` are set.
- **Payments are mocked.** Any card is accepted except one ending in `0002` (declined,
  402). Only the last four digits are stored.
- **Bookings are instant** (instant-book). No host approval step, so `pending` is never
  used in practice.
- **Single currency (INR)** in paise. Service fee is 14% and taxes 12% of nightly subtotal
  + cleaning fee, each rounded to whole rupees. Prices are frozen at booking time.
- **Dates use IST.** A stay is completed by a scheduler (every 5 minutes) once its
  checkout date has passed.
- **Search is eventually consistent** (normally under a second). booking-service is the
  source of truth, so a listing shown as free can still return 409 at checkout.
- **Superhost** = at least 10 reviews across the host's listings with an average of 4.8 or
  more, recomputed after each review. Only guests with a completed stay can review it,
  once.
- **Listing deletion is a soft delete.** Existing bookings keep working and search hides
  the listing.
- **Messaging and identity verification** are "Coming soon" pages.
- **Single-node Kafka** (replication factor 1) is a deliberate demo trade-off; the
  3-node Elasticsearch cluster shows replica handling.
- **Seed data** is fictional: Indian cities, generated text and CC0 photos.

## Repository layout

```
frontend/                 Next.js App Router + Tailwind (src/app, src/components, src/lib)
backend/shared/           JWT auth, SQLite/SQLAlchemy setup, event envelope, outbox relay, idempotent consumer, ES mapping
backend/services/         property, booking, search, search_ingestion, notification (each: app/, migrations/, tests/)
backend/seed/             demo data generator; each service seeds only its own DB
backend/scripts/          concurrency_demo.py
infra/                    docker-compose.yml, Caddyfile, Garage, cloudflared, Prometheus, Grafana, helper scripts
docs/                     architecture.md, erd.md, api.md, adr/, CREDITS.md
```
