"""'Today' for date validation is the date in India (IST), like the booking service."""

from datetime import UTC, date, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30), "IST")


def get_today() -> date:
    return datetime.now(UTC).astimezone(IST).date()
