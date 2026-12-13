"""Booking-specific Prometheus metrics (served with the shared ones, see shared/metrics.py)."""

from prometheus_client import Counter

BOOKINGS = Counter(
    "clonebnb_bookings_total",
    "Booking requests by outcome: confirmed, replayed (same idempotency key), "
    "conflict (409, dates taken), declined (402), rejected (other 4xx)",
    ["outcome"],
)
LOCK_RETRIES = Counter(
    "clonebnb_booking_lock_retries_total",
    "Optimistic-lock retries: listing_calendar.version changed between read and write",
)
