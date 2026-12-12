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
