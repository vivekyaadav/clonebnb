# ADR 0011: Experiences and services catalogue

## Context
Airbnb's home page has three tabs: Homes, Experiences and Services. clonebnb showed
"Coming soon" for the last two. The brief's core is booking homes, so these tabs should
look and browse like Airbnb's without a second booking engine. They also had to be added
to a live database that already holds users, bookings and reviews, which must not be
wiped.

## Decision
- **A read-only catalogue in the property service.** `offerings` (one table with
  `kind IN ('experience','service')`) and `offering_photos` live in properties.db with the
  hosts. Migration 0004 adds them. The API is `GET /offerings?kind=&city=&category=` and
  `GET /offerings/{id}`. The catalogue is tens of rows, so there is no pagination.
- **No events, no booking.** Nothing else consumes offerings, so no outbox events and no
  search index. The detail page shows the price and a disabled "Booking coming soon"
  button that links to stays in the same city. Making them bookable later would mean
  time slots in the booking service, which is out of scope.
- **Additive, idempotent seed.** `python -m seed offerings` (also part of `make seed`)
  inserts the 40 hand-written offerings only while the table is empty. It never touches
  existing rows, so it ran safely on the live database. Hosts are existing seeded hosts.
  Ratings are generated, because there are no stays behind them.
- **Photos.** 78 CC0 StockSnap photos found through Openverse
  (`seed/tools/build_offering_photos.py` writes `seed/offering_photos.json`, which is
  committed). They are uploaded to Garage by the same code as listing photos and served
  through imgproxy.
- **UI.** The Experiences and Services tabs reuse the home header. A category bar starts
  with **All**, like Airbnb's: "All" shows a scrolling row per category, and a single
  category (`?category=`) shows a grid. The row shell (`CardRow`) is shared with the home
  page's listing rows.

## Consequences
- Small and isolated: one migration, one router, one seed step, no change to booking,
  search or events.
- Offerings can't be searched or booked. The detail page says so plainly.
