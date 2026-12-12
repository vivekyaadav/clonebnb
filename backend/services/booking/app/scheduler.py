"""Background job: marks finished stays as completed (booking.completed events)."""

import asyncio
import logging
from collections.abc import Callable
from datetime import date

import anyio

from shared.db import Database

from .service import complete_finished_stays

log = logging.getLogger(__name__)


async def run_scheduler(db: Database, interval: float, clock: Callable[[], date]) -> None:
    while True:
        try:
            n = await anyio.to_thread.run_sync(complete_finished_stays, db, clock())
            if n:
                log.info("marked %d bookings completed", n)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("completion job failed; will retry")
        await asyncio.sleep(interval)
