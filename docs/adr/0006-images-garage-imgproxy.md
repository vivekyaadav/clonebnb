# ADR 0006 — Photos: Garage + imgproxy presets, no URL signing

Status: accepted (P1)

## Context
Listing photos must be stored privately (no public bucket), served resized and in a
modern format, and be cacheable by Cloudflare. MinIO is archived upstream, so object
storage is Garage (S3-compatible).

## Decision
- Originals live in the private Garage bucket `clonebnb-photos`. Only the property
  service (and imgproxy) hold S3 credentials.
- Image URLs are imgproxy-native: `<IMG_BASE>/insecure/<preset>/plain/<object key>`;
  imgproxy reads `s3://clonebnb-photos/<key>` (`IMGPROXY_BASE_URL`).
  - Production: `IMG_BASE = https://clonebnb-img.viveklabs.in`. The Cloudflare tunnel routes
    that hostname straight to imgproxy and Cloudflare caches the responses at the edge.
  - Local/LAN: `IMG_BASE = /img`; Caddy strips `/img` and proxies to imgproxy (same origin).
  - (P1 used a Caddy rewrite from `/img/<preset>/<key>`. It was dropped in P2 so the public
    image host needs no gateway hop.)
- Presets only: `w320, w480, w720, w960, w1440` (fit to width, WebP, q75–80).
  `IMGPROXY_ONLY_PRESETS=true` + `IMGPROXY_ALLOWED_SOURCES=s3://clonebnb-photos/`.
- **No URL signing.** Signing stops clients from asking for arbitrary processing or
  sources. Presets-only + allowed source gives the same protection, and the
  frontend can build URLs without a secret. URLs are stable, so CDN hit rates stay high.
- `Cache-Control: public, max-age=31536000`: objects are immutable (a changed photo
  gets a new key), so the CDN can cache for a year.
- Next.js `<Image>` uses a custom loader that maps the requested width to the
  nearest preset, so `srcset` works without Next's own optimizer.

## Uploads (P2)
Hosts upload with a presigned PUT (`POST /api/property/uploads/presign`). The URL is
signed for the page's own origin, and Caddy forwards only `PUT /<bucket>/uploads/*` to Garage
with the Host header unchanged, so the signature still verifies and no CORS is needed.
Keys are `uploads/<user id>/<uuid7>.<ext>`; listings may only reference their host's own uploads.

## Verification
`/img/insecure/w320/plain/<key>` → 200 `image/webp`, `Cache-Control: max-age=31536000, public`;
a non-preset option or a missing object → 4xx.

## Seed photo provenance
`backend/seed/photos.json`: 213 CC0 photos from StockSnap.io found via the Openverse API
(`seed/tools/build_photo_manifest.py`), then curated by hand (no people, no
brands). CC0 requires no attribution; creator + source page are still recorded per photo.
Every photo's source URL, page and creator is listed in `docs/CREDITS.md` (checked by
`seed/test_credits.py`). Photos are downloaded at seed time (cached in the property volume) and are not committed.
