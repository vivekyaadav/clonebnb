# clonebnb API (through the Caddy gateway, same origin)

All bodies are JSON. Money = integer **paise** (INR minor units). Dates = `YYYY-MM-DD`;
stays are half-open `[check_in, check_out)` (check_out night is not booked).
Auth = HttpOnly cookie `clonebnb_token` set by demo login (also accepts `Authorization: Bearer`).
Errors: `{"detail": "message"}` with 400 (validation), 401, 403, 404, 409 (conflict), 402 (payment declined).

## Property service — `/api/property`

Read API (P1): `GET /categories`, `GET /amenities`, `GET /listings?category&city&cursor&limit`,
`GET /listings/{id}`, `GET /listings/{id}/reviews?cursor&limit`,
`GET /auth/demo-users`, `POST /auth/demo-login {user_id}`, `POST /auth/logout`,
`GET /auth/session -> {user|null}`, `GET /auth/me`.

### Host listing management (P2, role `host`, only own listings)

`ListingIn`:
```json
{ "title": "str 5-120", "description": "str 20-5000", "property_type": "Villa",
  "room_type": "entire_place|private_room|shared_room", "max_guests": 1-16, "bedrooms": 0-20,
  "beds": 1-30, "bathrooms": 0.5-20 (step .5), "price_per_night": paise >= 50000,
  "cleaning_fee": paise >= 0, "min_nights": 1-30, "address": "str", "city": "str", "state": "str",
  "country": "India", "lat": -90..90, "lng": -180..180,
  "amenities": ["wifi", ...codes], "categories": ["beachfront", ...slugs],
  "photos": [{"object_key": "uploads/<user_id>/<uuid>.jpg", "width": 1200, "height": 800}],
  "status": "draft|published" }
```
Published listings need ≥ 1 photo (seed keys `seed/...` or the host's own `uploads/<own user id>/...`).

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/host/listings` | – | `ListingDetail[]` (own, incl. drafts, excl. deleted) |
| POST | `/host/listings` | `ListingIn` | 201 `ListingDetail` (version 1), emits `listing.created` |
| GET | `/host/listings/{id}` | – | `ListingDetail` (own, any status) |
| PUT | `/host/listings/{id}` | `ListingIn + {"version": int}` | `ListingDetail` (version+1), emits `listing.updated`; 409 if `version` is stale |
| DELETE | `/host/listings/{id}` | – | 204; soft delete (deleted_at, status archived, version+1), emits `listing.deleted` |
| POST | `/uploads/presign` | `{"content_type": "image/jpeg|image/png|image/webp"}` | `{"object_key", "upload_url", "headers": {"Content-Type": ...}}` |

Upload flow: presign → browser `PUT upload_url` with the returned headers and the file
body (same origin: the gateway routes `PUT /clonebnb-photos/uploads/*` to Garage) →
include `{object_key, width, height}` in `ListingIn.photos`. Images render via `/img/...`.

## Booking service — `/api/booking`

`Booking`:
```json
{ "id", "listing_id", "guest_id", "guest_name", "host_id", "check_in", "check_out", "guests",
  "status": "confirmed|cancelled|completed", "nightly_rate", "nights", "cleaning_fee",
  "service_fee", "taxes", "total", "currency", "created_at", "cancelled_at",
  "listing": {"title", "city", "state", "country", "photo_key"} }
```
`Quote`: `{ "listing_id", "check_in", "check_out", "guests", "nights", "nightly_rate", "subtotal",
"cleaning_fee", "service_fee", "taxes", "total", "currency" }`.
Pricing: subtotal = nightly_rate × nights; service_fee = 14% of (subtotal + cleaning_fee);
taxes = 12% of (subtotal + cleaning_fee); all rounded to whole rupees (multiples of 100 paise).

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/listings/{listing_id}/availability` | `?start=YYYY-MM-DD&end=YYYY-MM-DD` (≤ 366 days) | `{"listing_id", "unavailable": ["2026-12-20", ...], "min_nights", "max_guests", "price_per_night", "cleaning_fee", "currency"}` |
| POST | `/quotes` | `{listing_id, check_in, check_out, guests}` | `Quote`; 400 with reason if invalid; 409 if dates unavailable |
| POST | `/bookings` (auth) | `{listing_id, check_in, check_out, guests, idempotency_key, card_number}` | 201 `Booking`; 200 + same booking for a repeated idempotency_key; 409 `"Those dates were just booked"`; 402 if card ends in `0002` |
| GET | `/bookings/{id}` (guest or host of it) | – | `Booking` |
| POST | `/bookings/{id}/cancel` (guest or host of it) | – | `Booking` (status cancelled), frees the nights |
| GET | `/trips` (auth) | – | `{"upcoming": Booking[], "past": Booking[], "cancelled": Booking[]}` |
| GET | `/host/bookings` (role host) | `?listing_id=` optional | `Booking[]` for the host's listings, newest check-in first |

Validation (400): check_in must be after today (IST), check_out > check_in, nights ≥ min_nights,
nights ≤ 90, 1 ≤ guests ≤ max_guests, listing published and not deleted, guest ≠ host.

## Search service — `/api/search` (P3, read side over Elasticsearch)

`GET /listings` — all params optional:

| Param | Meaning |
|---|---|
| `q` | free text (destination or words): matches city/state/country strongly, then title/description |
| `check_in`, `check_out` | both or neither; listings whose `unavailable` ranges intersect `[check_in, check_out)` are excluded; nights must be ≥ listing `min_nights` |
| `guests` | `max_guests >= guests` |
| `min_price`, `max_price` | paise per night |
| `property_type`, `room_type`, `amenities` | repeatable (`?amenities=wifi&amenities=pool`); amenities must ALL match |
| `category` | category slug |
| `bedrooms`, `beds`, `bathrooms` | minimums |
| `superhost` | `true` → only superhosts |
| `bbox` | `west,south,east,north` (map viewport, `geo_bounding_box`) |
| `sort` | `relevance` (default) · `price_asc` · `price_desc` · `rating` |
| `cursor`, `limit` | `search_after` cursor (opaque), limit default 24, max 50 |

Response:
```json
{ "items": [SearchListing], "next_cursor": "opaque|null", "total": 57 }
```
`SearchListing` = the property `ListingCard` shape (`id, title, city, state, country, property_type,
room_type, max_guests, bedrooms, beds, price_per_night, currency, rating_avg, review_count, lat, lng,
is_superhost, photos[{id, object_key, width, height}]`) plus `nights` and `stay_total`
(price_per_night × nights, paise) when dates were given, else null.

`GET /price-histogram` — same filters minus price → `{"min", "max", "buckets": [{"from", "to", "count"}]}`
(30 equal buckets, paise) for the filters modal. `GET /healthz/elasticsearch` → cluster status.

Index `listings_v1` behind alias `listings`; consistency is eventual (outbox → Kafka → search-ingestion).

## Property service additions (P4)

Reviews (one per completed stay; eligibility comes from `booking.completed` events):

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/reviews/pending` (auth) | – | `[{booking_id, listing_id, listing_title, photo_key, city, checkout_date}]` stays the user can still review |
| POST | `/reviews` (auth) | `{booking_id, rating, cleanliness, accuracy, check_in, communication, location, value (all 1-5), body (10-2000 chars)}` | 201 `Review`; 403 not your stay / not completed; 409 already reviewed. Updates listing rating_avg/review_count, recomputes host superhost status, emits `listing.updated` (+ `review.created`) |

Wishlists (auth, own only):

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/wishlists` | – | `[{id, name, count, cover_photo_key, listing_ids}]` |
| POST | `/wishlists` | `{name, listing_id?}` | 201 wishlist (optionally with its first item) |
| GET | `/wishlists/{id}` | – | `{id, name, listings: ListingCard[]}` |
| PATCH | `/wishlists/{id}` | `{name}` | wishlist |
| DELETE | `/wishlists/{id}` | – | 204 |
| PUT / DELETE | `/wishlists/{id}/items/{listing_id}` | – | 204 (idempotent) |

Experiences and services (read-only catalogue, ADR 0011):

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/offerings?kind=experience\|service&city=&category=` | – | `[{id, kind, title, category, city, state, price, price_unit, duration_minutes, rating_avg, review_count, photos}]`, best rated first |
| GET | `/offerings/{id}` | – | the above + `description, max_guests, host`; 404 if unknown |

Co-host directory (read-only):

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/cohosts?city=` | – | `[{id, name, avatar_url, is_superhost, host_since, bio, listing_count, review_count, rating_avg, cities}]`: hosts with at least one published home (in `city`, if given), Superhosts first, then by review count; rating weighted by reviews |

Events also emitted by property: `user.upserted {user_id, name, email, is_host, is_superhost}` (for
the notification service's recipient directory) and `review.created {review_id, listing_id,
listing_title, host_id, author_id, author_name, rating}`.

## Notification service — `/api/notifications` (P4)

`Notification`: `{id, type, title, body, link, read_at, created_at}`.

| Method | Path | Response |
|---|---|---|
| GET | `/?cursor&limit` (auth) | `{items: Notification[], unread_count, next_cursor}` newest first |
| POST | `/{id}/read`, `/read-all` (auth) | 204 |
| GET | `/stream` (auth, `text/event-stream`) | SSE: `event: notification` + JSON data for each new notification of the user; `: ping` every 15 s |

Created from events: `booking.confirmed` → guest "Reservation confirmed" + host "New reservation"
(+ mock emails via Mailpit); `booking.cancelled` → guest + host; `booking.completed` → guest "How was
your stay? Leave a review"; `review.created` → host "New review".
