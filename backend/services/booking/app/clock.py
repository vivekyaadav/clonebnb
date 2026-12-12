"""'Today' for business rules is the date in India (IST, UTC+05:30).

Routes get it through the `get_today` dependency so tests can override it.
"""

from datetime import UTC, date, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30), "IST")


def today_ist() -> date:
    return datetime.now(UTC).astimezone(IST).date()


def get_today() -> date:
    return today_ist()
