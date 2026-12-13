# clonebnb

A full-stack, Airbnb-style stay booking platform, built for an SDE Fullstack assignment:
a Next.js front end over five FastAPI services, each with its own SQLite database. The
services exchange events through Kafka using a transactional outbox, and search runs on
Elasticsearch. It is self-hosted on a single VM behind a Cloudflare Tunnel.

**clonebnb — demo project, not affiliated with Airbnb.** It copies Airbnb's layout and UX
patterns, but uses its own logo, an open font (Inter), an open-source icon set (Lucide)
and CC0 photos ([docs/CREDITS.md](docs/CREDITS.md)).

| | |
|---|---|
| **Live site** | https://clonebnb.viveklabs.in |
| **Repository** | https://github.com/vivekyaadav/clonebnb |
| **Log in** | user menu (top right) → **Continue with Google**, or pick any seeded guest or host as a demo account |
| **Try a failed payment** | a card number ending in `0002`; any other number is accepted |
| **Demo data** | 90 homes in 27 Indian destinations, 24 experiences, 16 services, 46 users, ~900 reviews, past and upcoming stays |

## Contents

1. [Features](#features)
2. [Screenshots](#screenshots)
3. [Architecture](#architecture)
4. [Hosting and server](#hosting-and-server)
5. [Caching and image delivery (CDN)](#caching-and-image-delivery-cdn)
6. [Booking correctness (no double booking)](#booking-correctness-no-double-booking)
7. [Data model](#data-model)
8. [API overview](#api-overview)
9. [Run it locally](#run-it-locally)
10. [Testing](#testing)
11. [Security](#security)
12. [Assumptions, trade-offs and known limitations](#assumptions-trade-offs-and-known-limitations)
13. [Repository layout](#repository-layout)

## Features

**Guests**
- **Home page** in Airbnb's current layout:
  - Tabs: **All** / Homes / Experiences / Services.
  - A large Where / When / Who search bar. A white card slides to the active part, and the
    dropdown resizes with it. The bar shrinks into the compact pill as you scroll.
  - Rows of homes per destination that scroll sideways.
- **Search and explore:**
  - Text, dates, guests, price range (with a price histogram), type of place, rooms and
    beds, amenities and Superhost filters, plus quick filter chips.
  - Infinite scroll beside a map with price pins and "search as I move the map".
  - Cards have a swipeable photo carousel, a wishlist heart and a rating.
- **Listing page:**
  - 1 + 4 photo grid and a show-all-photos modal.
  - Host with Superhost badge, amenities and description.
  - Sticky reserve card: two-month date picker, guests, live price breakdown.
  - Reviews with six sub-ratings, and a map.
- **Booking:** checkout with a mock payment, then a confirmation page. Concurrent bookings
  of the same dates are safe (see [below](#booking-correctness-no-double-booking)).
- **Trips:** upcoming, past and cancelled stays. Guests can cancel, and review a stay once
  it is completed.
- **Wishlists:** save from any heart, and create or rename wishlists.
- **Experiences and services:**
  - 40 offerings: cooking classes, heritage walks, treks, private chefs, photographers and
    more.
  - A category bar that starts with **All**, and a detail page for each.
  - Browse-only (ADR 0011).
- **Notifications:** a live bell and toasts (Server-Sent Events), plus mock emails
  (Mailpit), for bookings, cancellations and reviews.
- **Sign in with Google** (OAuth 2.0 authorization code + PKCE, OpenID Connect), next to
  the demo accounts.

**Hosts**
- **Host dashboard:** my listings and their bookings.
- **Listings:** create, edit and delete them, with photos uploaded straight to object
  storage. A stale edit gets a 409.
- **Become a host:** a picker for Home, Experience or Service.
- **Refer a host:** a personal referral link with a copy button.
- **Find a co-host:** a directory of experienced local hosts, Superhosts first, filterable
  by city.

**Everywhere**
- Dark mode (follows the system, or set it in the menu).
- Responsive layouts for desktop, tablet and phone. On phones: Airbnb's bottom tab bar
  (Explore, Wishlists, Trips, Messages and a Profile avatar with an unread dot) that hides
  while scrolling down, and a full-bleed listing page with a sticky price bar.
- "Coming soon" pages for messages and identity verification.
- **Monitoring:** Prometheus metrics from every service, the gateway, Kafka and
  Elasticsearch, with a provisioned Grafana dashboard (ADR 0010).

## Screenshots

All captured from the live site (demo accounts, CC0 photos).

| Home: tabs, Where / When / Who bar, rows per destination | Search with filters, price-pin map and "search as I move the map" |
|---|---|
| ![Home page](docs/screenshots/home.jpg) | ![Search results with map](docs/screenshots/search-map.jpg) |
| **Listing: 1 + 4 photo grid, host, sticky reserve card** | **Experiences catalogue** |
| ![Listing page](docs/screenshots/listing.jpg) | ![Experiences](docs/screenshots/experiences.jpg) |
| **Trips (past stays, reviews after a completed stay)** | **Host dashboard: listings and reservations** |
| ![Trips](docs/screenshots/trips.jpg) | ![Host dashboard](docs/screenshots/host-dashboard.jpg) |

| Phone: home with the bottom tab bar | Phone: listing page in dark mode |
|---|---|
| <img src="docs/screenshots/mobile-home.jpg" alt="Mobile home" width="300"> | <img src="docs/screenshots/mobile-listing-dark.jpg" alt="Mobile listing, dark mode" width="300"> |

## Architecture

### System and hosting

![clonebnb architecture: browser → Cloudflare → tunnel → Caddy → services → data stores](docs/diagrams/architecture.png)

### Event flow

![Event flow: producers write an outbox row in the same transaction; Kafka; idempotent consumers](docs/diagrams/events.png)

### Caching and image CDN

![Caching layers: browser caches, Cloudflare edge cache for images and static assets, imgproxy resizing from the private Garage bucket; API responses never cached](docs/diagrams/caching.png)

Green boxes are caches; API responses (orange) are always live. Details in
[Caching and image delivery (CDN)](#caching-and-image-delivery-cdn).

The diagram sources are in [docs/diagrams/](docs/diagrams/) (`*.mmd`, Mermaid 12.4.1).
`render.mjs` regenerates the PNG/SVG files.

### Services

| Service | Owns | Responsibility | Consumes |
|---|---|---|---|
| **property** | `properties.db` | Users, auth (Google + demo, JWT), listings, photos, amenities, categories, host CRUD, presigned uploads, reviews, rating and Superhost aggregation, wishlists, experiences/services, co-host directory | `booking.completed` → the guest may review that stay |
| **booking** | `bookings.db` | Availability, quotes, bookings with optimistic locking, mock payments, trips, host bookings, the scheduler that marks stays completed | `listing.*` → local `listing_snapshot` (price, rules, status) |
| **search** | – (reads ES) | Full-text search, filters, dates, guests, map bounding box, sorting, `search_after` paging, price histogram | – |
| **search-ingestion** | ES index `listings_v1` | Builds the search read model with version-guarded upserts; dead-letter topic | both topics |
| **notification** | `notifications.db` | In-app notifications, SSE stream, emails through Mailpit | `user.upserted`, `booking.*`, `review.created` |
| **frontend** | – | Next.js App Router (server rendering + client data fetching with TanStack Query) | – |

### Events

Every event uses the envelope `{event_id, event_type, aggregate_id, occurred_at, version,
payload}` and carries the state consumers need (event-carried state transfer).

| Topic (key) | Event | Producer | Consumers |
|---|---|---|---|
| `property-events` (listing id) | `listing.created` / `listing.updated` / `listing.deleted` | property | booking (`listing_snapshot`), search-ingestion (index) |
| `property-events` (user id) | `user.upserted` | property | notification (recipients) |
| `property-events` (listing id) | `review.created` | property | notification (tell the host) |
| `booking-events` (listing id) | `booking.confirmed` / `booking.cancelled` | booking | search-ingestion (`unavailable` dates), notification (guest + host, email) |
| `booking-events` (listing id) | `booking.completed` | booking | property (review eligibility), search-ingestion, notification |
| `*.dlq` | any message that failed 3 times | consumers | kept for inspection and replay |

Payload details: [docs/architecture.md](docs/architecture.md#events).

### Design decisions

- **Database per service.** A service reads and writes only its own SQLite file; there
  are no cross-database joins or foreign keys. Data another service needs arrives as an
  event (event-carried state transfer). For example, the booking service never calls the
  property service. It prices a stay from its own `listing_snapshot`, kept up to date by
  `listing.*` events.
- **Transactional outbox** (ADR 0003). A domain change and its event row are written in
  one SQLite transaction, and a relay inside the service publishes pending rows to Kafka
  in order. No event is lost if Kafka is down, and none is published for a rolled-back
  change. Delivery is at least once, so every consumer is idempotent: a
  `processed_events` table, or Elasticsearch external versioning. A message that fails
  3 times goes to a `*.dlq` topic, so it never blocks its partition.
- **Kafka key = listing id,** so all events about one listing stay in order in one
  partition. Topics keep events forever, so the search index can be rebuilt by replaying
  them (ADR 0008).
- **Search is a read model.** Elasticsearch is never the source of truth. Availability is
  indexed as `date_range` values (`unavailable`), so a date search excludes booked homes,
  and the booking service still checks at checkout.
- **Images:**
  - Browsers upload straight to object storage with a presigned PUT; the API never
    handles the file bytes.
  - Reads go through imgproxy, which resizes to fixed width presets and serves WebP.
    Cloudflare caches the results for a year (ADR 0006). See
    [Caching and image delivery](#caching-and-image-delivery-cdn).
- **IDs** are UUIDv7 (time-ordered, so feeds sort by id). **Money** is integer paise.
  **Stay dates** are half-open `[check_in, check_out)`.

The decisions are recorded in [docs/adr/](docs/adr/):

| ADR | Decision |
|---|---|
| [0001](docs/adr/0001-monorepo-and-service-layout.md) | Monorepo and service layout |
| [0002](docs/adr/0002-sqlite-configuration.md) | SQLite configuration (WAL, busy_timeout, foreign keys) |
| [0003](docs/adr/0003-transactional-outbox.md) | Transactional outbox and relay |
| [0004](docs/adr/0004-auth-mock-jwt.md) | Demo auth with JWT cookies |
| [0005](docs/adr/0005-dependency-versions.md) | Pinned dependency versions |
| [0006](docs/adr/0006-images-garage-imgproxy.md) | Images: Garage, imgproxy, CDN, uploads |
| [0007](docs/adr/0007-booking-optimistic-locking.md) | Booking with optimistic locking |
| [0008](docs/adr/0008-search-index-and-ingestion.md) | Search index and ingestion |
| [0009](docs/adr/0009-google-sign-in.md) | Sign in with Google |
| [0010](docs/adr/0010-observability.md) | Metrics and dashboards |
| [0011](docs/adr/0011-experiences-and-services.md) | Experiences and services catalogue |
| [0012](docs/adr/0012-extra-homes-additive-seed.md) | Adding homes to a live catalogue without a reset |

More detail on events and request flows: [docs/architecture.md](docs/architecture.md).

### Tech stack

Every dependency and Docker image is pinned to an exact version (ADR 0005).

| Layer | Choice |
|---|---|
| Frontend | Next.js 16.5 (App Router, TypeScript), React 19.3, Tailwind CSS 4.3, TanStack Query 5, react-day-picker 10, MapLibre GL 6 (OpenFreeMap tiles), next-themes, Lucide icons |
| Backend | Python 3.15, FastAPI 0.168, SQLAlchemy 2.1 + Alembic, Pydantic 2, aiokafka, httpx, PyJWT |
| Data | SQLite (WAL), one database per service · Elasticsearch 9.5.7 (3 nodes) |
| Messaging | Apache Kafka 4.4.0 (KRaft, no ZooKeeper) |
| Media | Garage v2.6.0 (S3-compatible object storage) · imgproxy v4.0.27 |
| Edge | Caddy 2.11.9 · cloudflared 2026.12.0 · Cloudflare DNS/TLS/CDN |
| Ops | Prometheus v3.17.0 · Grafana 13.3.3 · elasticsearch-exporter v1.11.0 · kafka-exporter v1.12.0 · Mailpit v1.35.0 |

## Hosting and server

### Infrastructure

The site is self-hosted. Nothing runs on a managed cloud service except Cloudflare's
edge.

| | |
|---|---|
| **Hypervisor** | Proxmox VE on self-managed hardware |
| **VM** | `airbnb-dev`, KVM guest: 4 vCPU, ~11 GB RAM (balloon), 58 GB disk |
| **OS** | Ubuntu 24.04.5 LTS, with `vm.max_map_count=262144` for Elasticsearch |
| **Runtime** | Docker Engine 29.10, Docker Compose 5.8 |
| **Stack** | `make deploy PROFILE=full`: 19 containers, using ~4.8 GB RAM in steady state (3 × ~1.05 GB for Elasticsearch, ~620 MB for Kafka; each app service is under 100 MB) |
| **Domain** | `viveklabs.in`, DNS on Cloudflare |

### Request path

```
browser ──HTTPS──▶ Cloudflare edge (DNS, TLS, DDoS protection, CDN)
                      │  Cloudflare Tunnel: an outbound-only connection opened by cloudflared on the VM
                      ▼
               cloudflared (container) ──▶ clonebnb.viveklabs.in      → Caddy gateway :80
                                       └─▶ clonebnb-img.viveklabs.in  → imgproxy :8080 (cached at the edge for 1 year)
```

- **No inbound port is opened** on the VM or the router for the public site. `cloudflared`
  dials out to Cloudflare, and Cloudflare forwards requests down that connection. TLS
  terminates at Cloudflare. The hostname-to-service routes are in
  [`infra/cloudflared/config.yml`](infra/cloudflared/config.yml). The tunnel's
  credential is the `CLOUDFLARE_TUNNEL_TOKEN` environment variable, which is only in
  `.env` and never committed.
- **Caddy** ([`infra/caddy/Caddyfile`](infra/caddy/Caddyfile)) is the single entry point.
  It routes by path, so the browser only ever talks to one origin (no CORS):

  | Path | Goes to | Notes |
  |---|---|---|
  | `/api/property/*` | property:8000 | |
  | `/api/booking/*` | booking:8000 | |
  | `/api/search/*` | search:8000 | |
  | `/api/notifications*` | notification:8000 | `flush_interval -1` so SSE events stream immediately |
  | `PUT /<bucket>/uploads/*` | garage:3900 | presigned uploads only, 15 MB body limit |
  | `/img/*` | imgproxy:8080 | same-origin image path for local development |
  | everything else | frontend:3000 | Next.js |

  Caddy also compresses responses (zstd/gzip), trusts the client IP only from private
  proxy ranges, runs with its admin API off, and exposes its metrics on an internal
  `:9180` listener that isn't routed publicly.
- **Admin and ops ports** are published on the VM only for the private LAN / Tailscale,
  never through the tunnel: gateway `:8080` (direct access), Grafana `:3001`, Mailpit
  `:8025`. Prometheus and every service's `/metrics` endpoint stay inside the Docker
  network.

### Containers

| Container | Image | Role |
|---|---|---|
| frontend | `clonebnb-frontend:prod` (Next.js standalone build) | Web app, server rendering |
| property, booking, search, notification, search-ingestion | `clonebnb-backend` (one Python image, a different entry point per service) | APIs and workers |
| gateway | caddy 2.11.9-alpine | Reverse proxy |
| cloudflared | cloudflare/cloudflared 2026.12.0 | Tunnel connector |
| kafka | apache/kafka 4.4.0 | Event log (KRaft, single broker) |
| es01, es02, es03 | elasticsearch 9.5.7 | Search cluster (512 MB heap each; `listings_v1` with 1 primary + 2 replicas) |
| garage | dxflrs/garage v2.6.0 | S3 object storage (private bucket) |
| imgproxy | darthsim/imgproxy v4.0.27 | Image resizing |
| mailpit | axllent/mailpit v1.35.0 | Mock SMTP + inbox |
| prometheus, grafana, es-exporter, kafka-exporter | (see the tech stack) | Monitoring |

- Every long-running container has `restart: unless-stopped`, so the stack comes back
  after a VM reboot.
- 13 services have Docker health checks.
- Start-up order:
  - The backend services start only after `kafka-init` has created the topics, which
    itself waits for a healthy Kafka.
  - search-ingestion backs off and retries the *same* message while Elasticsearch is
    unavailable. It never commits the Kafka offset or dead-letters it, so nothing is lost
    when the cluster starts late.
- Each Python service runs its Alembic migrations on startup, before it serves traffic.

### Persistent data

All state is in named Docker volumes:

- `property-data`, `booking-data`, `notification-data`: the SQLite databases.
- `kafka-data`.
- `es01-data` … `es03-data`.
- `garage-meta` / `garage-data`.
- `prometheus-data`, `grafana-data`.

`make down` keeps them, and only `make clean` deletes them (it asks first). Elasticsearch
can be thrown away at any time: it is rebuilt from the Kafka topics.

### Deploying from scratch

```bash
# on a fresh Ubuntu VM with Docker installed
sudo sysctl -w vm.max_map_count=262144             # and persist it in /etc/sysctl.d/
git clone https://github.com/vivekyaadav/clonebnb && cd clonebnb
make env                                            # writes .env with random secrets (mode 600)
# add to .env: CLOUDFLARE_TUNNEL_TOKEN, PUBLIC_IMG_BASE=https://<img host>,
#              GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET (optional)
make deploy PROFILE=full                            # build, start, wait for health, start the tunnel
make seed                                           # idempotent: safe to run again
```

Cloudflare setup:
1. Create a tunnel in Cloudflare Zero Trust.
2. Point a proxied CNAME for each hostname to `<tunnel-id>.cfargotunnel.com`.
3. Put the tunnel id in `infra/cloudflared/config.yml`.

For Google sign-in, register `https://<host>/api/property/auth/google/callback` as an
authorized redirect URI.

### Updating and operating

| Task | Command |
|---|---|
| Ship a change to one service | `docker compose -f infra/docker-compose.yml --env-file .env --profile full --profile tunnel up -d --build <service>` |
| Status / logs | `make ps PROFILE=full` · `make logs S=booking` |
| Add data to a live site | `python -m seed <step>` inside the owning service (see `make seed`). Every step is additive and idempotent, so the live data is never wiped (ADR 0012). |
| Back up a database online | `docker compose … exec -T property python -c "import os,sqlite3; s=sqlite3.connect(os.environ['DATABASE_PATH']); s.backup(sqlite3.connect('/data/properties.bak'))"` (SQLite's online backup API is safe while the service runs) |
| Full reset (destroys data) | `make reset-data` (asks first) |

The live site went through the same flow as development, and every data change was
additive. Experiences, services and the extra 30 homes were added to the running site
after taking backups, without a reset.

### Monitoring

Prometheus scrapes every service, the gateway, Kafka (through kafka-exporter) and
Elasticsearch (through es-exporter). Grafana is provisioned from code
(`infra/grafana/`, dashboard generated by `build_dashboard.py`) with these panels:
- Request rate, p50/p95/p99 latency and 5xx ratio per service and route.
- Booking outcomes (confirmed / conflict / declined) and optimistic-lock retries.
- Outbox backlog and published events.
- Events consumed, consumer lag and DLQ size.
- Elasticsearch cluster health.

## Caching and image delivery (CDN)

### Image pipeline: private object storage → on-the-fly resizing → CDN

Photos are stored once, at full size, in a **private** Garage S3 bucket, and are never
served straight from it. Each resized version is generated once by imgproxy and then
served from Cloudflare's edge, close to the visitor (ADR 0006).

![Caching and image CDN diagram](docs/diagrams/caching.png)

```
upload:  browser ──presigned PUT (10 min, uploads/<user_id>/…)──▶ Caddy ──▶ Garage bucket (private)

view:    browser ──GET https://clonebnb-img.viveklabs.in/insecure/w480/plain/<key>
           │
           ▼
         Cloudflare edge cache ── HIT ──▶ image returned from the nearest edge (no traffic to the VM)
           │ MISS (first request for this photo + size, per edge location)
           ▼
         Cloudflare Tunnel ──▶ imgproxy ──▶ reads s3://clonebnb-photos/<key> from Garage
                                  │  resize to the preset width, convert to WebP (q75–80)
                                  ▼
                               Cache-Control: public, max-age=31536000 ──▶ Cloudflare stores it for a year
```

How each piece makes images open faster:

| Technique | Where | Effect |
|---|---|---|
| **CDN edge caching** | `clonebnb-img.viveklabs.in` is proxied by Cloudflare; imgproxy sends `Cache-Control: public, max-age=31536000` (`IMGPROXY_TTL`) | After the first view, images come from Cloudflare's edge without touching the VM. Measured on the live site: **~0.18–0.24 s on a miss vs ~0.08 s on a hit (≈2.5× faster)**, and the VM's upload bandwidth and CPU aren't used for repeat views. |
| **Immutable keys** | A changed photo always gets a new object key (UUIDv7) | Year-long caching is safe; nothing ever needs purging. |
| **Five fixed width presets** | `w320 · w480 · w720 · w960 · w1440`; `IMGPROXY_ONLY_PRESETS=true` | Each photo has at most five URLs, so the cache hit rate stays high. Unknown sizes or options are rejected, so nobody can use the server to make arbitrary resizes. |
| **WebP, sized to the slot** | imgproxy presets (`f:webp`, quality 75–80) | A card thumbnail (w480) is ~6–30 KB. Phones download the small preset instead of a full-size JPEG. |
| **Responsive `srcset`** | `frontend/src/lib/image-loader.ts` (custom next/image loader rounds each requested width up to a preset) + a `sizes` attribute on every image | The browser picks the smallest preset that is sharp enough for the screen and pixel density. |
| **Lazy loading and priority** | next/image lazy-loads by default; the first row's photos use `priority` | Photos below the fold load only when they come into view; the first visible ones load first (better LCP). |
| **Carousel loads on demand** | `PhotoCarousel` mounts photo *n+1* only when the user reaches photo *n* | A card with 7 photos downloads 1–2 until someone swipes. |
| **Separate image hostname** | The tunnel routes the image host straight to imgproxy, skipping the gateway | One less hop on a miss; image traffic doesn't compete with API traffic at Caddy. |
| **No URL signing needed** | Presets only + `IMGPROXY_ALLOWED_SOURCES=s3://clonebnb-photos/` | The frontend builds stable URLs without a secret, and stable URLs are what make the CDN cache effective. |

### Other caching layers

| Layer | What | Setting |
|---|---|---|
| CDN + browser | Next.js JS/CSS bundles (content-hashed file names) | `public, max-age=31536000, immutable` |
| Browser | MapLibre map worker script | `max-age=86400` |
| Browser memory | API data (listings, offerings, wishlists, user, …) | TanStack Query, `staleTime` 60 s by default (`components/providers.tsx`), tuned per query: repeat visits and tab switches render instantly without refetching |
| Read models | Data owned by another service, copied locally by events | booking's `listing_snapshot` (pricing without calling property); Elasticsearch for all search reads |
| In-process | Settings objects, the deterministic seed generator | `functools.lru_cache` / `cache` |

**Deliberately not cached:**
- **API responses** (`/api/*` is `cf-cache-status: DYNAMIC`). Prices, availability and
  bookings must always be current, and booking correctness depends on the database at the
  moment of booking (see below).
- **The notification stream**, which sends `Cache-Control: no-cache` so events arrive
  immediately.
- **No Redis.** At this scale, search goes to Elasticsearch and images to the CDN, and
  SQLite reads on the same host are fast. Natural next steps would be short edge caching
  of public catalogue reads (categories, amenities, offerings; e.g. `max-age=60,
  stale-while-revalidate`), then Redis for hot listing pages if traffic grew.

## Booking correctness (no double booking)

The core requirement: the same nights can never be sold twice, even under concurrent
requests (ADR 0007).

1. Read `v = listing_calendar.version` and the price from `listing_snapshot`.
2. Validate: no `booked_nights` in `[check_in, check_out)`, guests ≤ max, nights ≥ the
   minimum, dates in the future.
3. `BEGIN IMMEDIATE`; insert the booking, one `booked_nights` row per night, the payment
   and an outbox `booking.confirmed`.
4. `UPDATE listing_calendar SET version = v+1 WHERE listing_id = ? AND version = v`. If 0
   rows changed, someone else won the race: roll back and retry (up to 3 times), then
   return **409 "Those dates were just booked"**.
5. Commit. As a second guard at the database level, `booked_nights` has the primary key
   `(listing_id, night)`, so an overlap fails with an IntegrityError and returns 409. A
   repeated `idempotency_key` returns the existing booking (safe client retries).
6. Cancel deletes the booking's nights, bumps the calendar version and emits
   `booking.cancelled`.
7. A scheduler (every 5 minutes) marks stays `completed` after checkout and emits
   `booking.completed`, which allows the guest to review the stay.

**Proof:** `backend/services/booking/tests/test_concurrency.py` fires 50 concurrent
requests for the same dates and asserts exactly **1 × 201 and 49 × 409**. The same demo
can be run against the running stack, and it shows the result in Grafana:

```bash
docker run --rm --network clonebnb_default -v $PWD/backend/scripts:/s:ro clonebnb-backend:test \
  python /s/concurrency_demo.py http://gateway
```

## Data model

The full ERD, with every column, is in [docs/erd.md](docs/erd.md) (Mermaid).

- **properties.db:**
  - `users` (with `google_sub`)
  - `listings` (`version` for edit conflicts; soft delete)
  - `listing_photos`, `amenities` / `listing_amenities`, `categories` / `listing_categories`
  - `reviews` (one per stay, six sub-ratings), `review_eligibility`
  - `wishlists` / `wishlist_items`
  - `offerings` / `offering_photos` (experiences and services)
  - `outbox`, `processed_events`
- **bookings.db:**
  - `listing_snapshot` (replica)
  - `listing_calendar` (the optimistic-lock row)
  - `bookings` (price frozen at booking time; status
    pending | confirmed | cancelled | completed)
  - `booked_nights` (PK `(listing_id, night)`, the overlap guard)
  - `payments` (mock), `outbox`, `processed_events`
- **notifications.db:** `notifications`, `recipients` (from `user.upserted`),
  `processed_events`.
- **Elasticsearch `listings_v1`** behind the alias `listings`:
  - title/description as `text`
  - city, types, amenities and categories as `keyword`
  - `location` as a `geo_point`
  - `unavailable` as a `date_range` array

SQLite runs with WAL, `busy_timeout` and foreign keys on (ADR 0002). Schema changes are
Alembic migrations.

## API overview

All APIs go through the gateway, on the same origin, under `/api/<service>`. Interactive
OpenAPI docs are at `/api/property/docs`, `/api/booking/docs`, `/api/search/docs` and
`/api/notifications/docs`. The full contract is in [docs/api.md](docs/api.md).

| Service | Main endpoints |
|---|---|
| property | **auth:** `GET /auth/providers`, `GET /auth/google/start`, `GET /auth/google/callback`, `GET /auth/demo-users`, `POST /auth/demo-login`, `GET /auth/me` · **catalogue:** `GET /categories`, `/amenities`, `/listings`, `/listings/{id}`, `/listings/{id}/reviews`, `/offerings?kind=&city=&category=`, `/offerings/{id}`, `/cohosts?city=` · **host:** `GET/POST /host/listings`, `GET/PUT/DELETE /host/listings/{id}` (PUT needs `version`; a stale one gives 409), `POST /uploads/presign` · **reviews:** `GET /reviews/pending`, `POST /reviews` · **wishlists:** `GET/POST /wishlists`, `GET/PATCH/DELETE /wishlists/{id}`, `PUT/DELETE /wishlists/{id}/items/{listing_id}` |
| booking | `GET /listings/{id}/availability`, `POST /quotes`, `POST /bookings` (idempotent; 409 conflict; 402 declined card), `GET /bookings/{id}`, `POST /bookings/{id}/cancel`, `GET /trips`, `GET /host/bookings` |
| search | `GET /listings?q&check_in&check_out&guests&min_price&max_price&property_type&room_type&amenities&category&bedrooms&beds&bathrooms&superhost&bbox&sort&cursor&limit` → `{items, next_cursor, total}` · `GET /price-histogram` |
| notifications | `GET /` (paged, with `unread_count`), `POST /{id}/read`, `POST /read-all`, `GET /stream` (SSE) |

## Run it locally

Requirements: Docker with Compose, GNU make and openssl. Elasticsearch needs
`sudo sysctl -w vm.max_map_count=262144` on the host.

```bash
git clone https://github.com/vivekyaadav/clonebnb && cd clonebnb
make up              # first run writes .env with random secrets, builds, starts, waits until healthy
make seed            # 46 users, 90 homes, ~900 reviews, past + upcoming stays, 24 experiences, 16 services
open http://localhost:8080
```

| Command | What it does |
|---|---|
| `make up` | `dev` profile: single-node Elasticsearch, ~3.5 GB RAM (monitoring included) |
| `make up PROFILE=full` | 3-node Elasticsearch cluster (1 primary + 2 replicas), ~4.8 GB RAM |
| `make up FRONTEND=dev` | `next dev` with hot reload instead of the production build |
| `make seed` | Seed every service's database (each service seeds only its own; idempotent) |
| `make test` | Backend ruff + pytest (with Kafka integration) and frontend ESLint + TypeScript |
| `make deploy` | `make up` + Cloudflare Tunnel |
| `make reset-data` | Wipe databases, Kafka and Elasticsearch (photos kept), then start and seed again (asks first) |
| `make down` / `make clean` | Stop and keep data / stop and delete all data (asks first) |
| `make help` | List every command |

Local extras: Mailpit at http://localhost:8025, and Grafana at http://localhost:3001 (user
`admin`, password `GRAFANA_ADMIN_PASSWORD` from `.env`).

## Testing

`make test` runs the backend suite (123 tests, plus 2 that need a live Elasticsearch)
and the frontend checks. Highlights:

- **Concurrency:** 50 parallel bookings for the same nights give exactly 1 success and
  49 conflicts. A repeated idempotency key returns the same booking.
- **Outbox and consumers:** an event is written atomically with its change; consumers
  ignore duplicates and stale versions; poison messages go to the DLQ. This includes
  integration tests against a real Kafka broker.
- **Domain rules:** pricing, minimum nights, guest limits, cancellation, completion,
  review eligibility, Superhost recalculation, and edit conflicts (stale `version` → 409).
- **Search:** query building and mapping. With `ELASTICSEARCH_URL` set, integration tests
  run against a live cluster.
- **Auth:** JWT cookies, demo login, and the Google OAuth flow (state, PKCE, ID-token
  checks).
- **Seed:** deterministic output (the additive seeds don't change existing IDs),
  idempotency, and every photo credited.
- **Frontend:** ESLint and strict TypeScript. The main flows (search → listing → book →
  trips → cancel; wishlist; host bell and notification email) were checked end to end in a
  headless browser.

## Security

- **No secrets in the repo:**
  - `.env` is untracked and mode 600; `make env` generates random secrets.
  - `.env.example` documents every variable.
  - The tunnel token, JWT secret, Google client secret and Grafana password live only in
    `.env`.
- **Auth:**
  - JWTs are signed and sent as `HttpOnly; Secure; SameSite=Lax` cookies.
  - Google sign-in uses PKCE, `state` and `nonce`, and checks the ID token's `iss` / `aud`
    / `exp`.
  - After login, redirects only go to local paths (no open redirect).
- **Uploads:**
  - The API issues presigned PUT URLs that expire after 10 minutes, scoped to the host's
    own `uploads/<user_id>/` prefix.
  - The gateway accepts only those PUTs (15 MB limit).
  - The bucket is private; reads go through imgproxy presets only.
- **Exposure:**
  - Nothing listens on a public IP.
  - Monitoring, Mailpit and metrics are not reachable through the tunnel.
  - Caddy's admin API is off.
- **Payments are mocked:** only the last four card digits are stored.

## Assumptions, trade-offs and known limitations

- **Auth is simplified:**
  - Google sign-in or a seeded demo account; no passwords.
  - A new Google user starts as a guest.
  - Demo accounts are for reviewers.
- **Payments are mocked.** A card ending in `0002` is declined (402); any other is
  approved.
- **Instant book:** no host approval step, so `pending` exists in the model but isn't
  used.
- **Pricing:**
  - Single currency (INR, in paise).
  - Service fee 14% and taxes 12% of nightly subtotal + cleaning fee.
  - Prices are frozen at booking time.
- **Dates use IST.**
- **Search is eventually consistent** (usually under a second). The booking service is the
  source of truth, so a home shown as free can still return 409 at checkout.
- **Superhost** = at least 10 reviews across a host's homes with an average of 4.8 or
  more, recomputed after each review.
- **Experiences and services** are a browsable catalogue and can't be booked yet. Messages,
  identity verification and referral rewards are "Coming soon" or demo-only.
- **Single VM:**
  - The whole stack is one failure domain on self-managed hardware.
  - For production I'd move to:
    - at least two app hosts behind the tunnel (cloudflared supports multiple replicas);
    - a 3-broker Kafka cluster (replication factor 3, `min.insync.replicas=2`);
    - managed or replicated storage.
- **SQLite** fits one writer per service and this scale, with WAL, `BEGIN IMMEDIATE` and
  the version check. Scaling a service horizontally would mean moving its database to a
  server database. The outbox and event contracts would stay the same.
- **Single Kafka broker** (replication factor 1) is a deliberate demo trade-off; the
  3-node Elasticsearch cluster shows replica handling.
- **Backups are manual** (SQLite online backups taken before every data change on the live
  site). Next steps would be a nightly cron backup to off-site object storage, and
  alerting rules in Prometheus.
- **Seed data is fictional:** Indian destinations, generated text and ratings, and CC0
  photos.

## Repository layout

```
frontend/                 Next.js App Router + Tailwind (src/app, src/components, src/lib)
backend/shared/           JWT auth, SQLite/SQLAlchemy setup, event envelope, outbox relay, idempotent consumer, metrics
backend/services/         property, booking, search, search_ingestion, notification (each: app/, migrations/, tests/)
backend/seed/             deterministic demo-data generator + additive seed steps; photo manifests and tools
backend/scripts/          concurrency_demo.py, container health check, start script
infra/                    docker-compose.yml (profiles dev/full/tunnel/test), Caddyfile, cloudflared, Garage,
                          Prometheus, Grafana (provisioning + dashboard generator), helper scripts
docs/                     architecture.md, diagrams/, screenshots/, erd.md, api.md, adr/, CREDITS.md
Makefile                  every common task (make help)
```
