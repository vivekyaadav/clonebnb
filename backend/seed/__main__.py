"""Usage: python -m seed <service>

Idempotent: safe to run repeatedly. P0 provides the runner; data sets arrive with
their phases (P1: users/listings/photos, P2: bookings, P4: reviews/wishlists).
"""

import argparse
import logging
import sys

from shared.db import Database
from shared.logging import configure_logging

log = logging.getLogger("seed")


def seed_property(db: Database) -> None:
    log.info("property: nothing to seed yet (P1 adds hosts, guests, ~60 listings)")


def seed_booking(db: Database) -> None:
    log.info("booking: nothing to seed yet (P2 adds past + future bookings)")


SEEDERS = {
    "property": ("services.property.app.settings", seed_property),
    "booking": ("services.booking.app.settings", seed_booking),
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
