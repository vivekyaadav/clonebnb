"""Usage: python -m seed <service>

Idempotent: safe to run repeatedly. P0 provides the runner; data sets arrive with
their phases (P1: users/listings/photos/reviews, P2: bookings).
"""

import argparse
import logging
import sys

from shared.db import Database
from shared.logging import configure_logging

log = logging.getLogger("seed")


def seed_property(db: Database) -> None:
    from seed import property as property_seed

    property_seed.run(db)


def seed_booking(db: Database) -> None:
    from seed import booking as booking_seed

    booking_seed.run(db)


def seed_users_events(db: Database) -> None:
    from seed import property as property_seed

    property_seed.backfill_user_events(db)


def seed_extra_homes(db: Database) -> None:
    from seed import property as property_seed

    property_seed.run_extra_homes(db)


def seed_extra_stays(db: Database) -> None:
    from seed import booking as booking_seed

    booking_seed.run_extra_stays(db)


def seed_offerings(db: Database) -> None:
    from seed import offerings

    offerings.run(db)


def seed_booking_extras(db: Database) -> None:
    from seed import booking_extras

    booking_extras.run(db)


SEEDERS = {
    "property": ("services.property.app.settings", seed_property),
    "booking": ("services.booking.app.settings", seed_booking),
    # P4 additions for databases seeded earlier (both idempotent):
    "users-events": ("services.property.app.settings", seed_users_events),
    "booking-extras": ("services.booking.app.settings", seed_booking_extras),
    # Experiences and services, added to an already seeded properties.db (idempotent):
    "offerings": ("services.property.app.settings", seed_offerings),
    # 30 more homes for an already seeded catalogue (both idempotent; property first):
    "extra-homes": ("services.property.app.settings", seed_extra_homes),
    "extra-stays": ("services.booking.app.settings", seed_extra_stays),
}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m seed")
    parser.add_argument("service", choices=sorted(SEEDERS))
    args = parser.parse_args(argv)
    configure_logging("seed")

    import importlib

    settings_module, seeder = SEEDERS[args.service]
    settings = importlib.import_module(settings_module).get_settings()
    db = Database(settings.database_path)
    try:
        seeder(db)
    finally:
        db.dispose()
    log.info("%s: seed complete", args.service)
    return 0


if __name__ == "__main__":
    sys.exit(main())
