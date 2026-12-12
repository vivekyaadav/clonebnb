from functools import lru_cache

from shared.config import DatabaseSettings

API_PREFIX = "/api/booking"
TOPIC = "booking-events"


class Settings(DatabaseSettings):
    service_name: str = "booking"
    database_path: str = "/data/bookings.db"


@lru_cache
def get_settings() -> Settings:
    return Settings()
