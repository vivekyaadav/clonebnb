from functools import lru_cache

from shared.config import DatabaseSettings

API_PREFIX = "/api/booking"
TOPIC = "booking-events"
PROPERTY_TOPIC = "property-events"


class Settings(DatabaseSettings):
    service_name: str = "booking"
    database_path: str = "/data/bookings.db"
    consumer_enabled: bool = True
    consumer_group: str = "booking-service"
    scheduler_enabled: bool = True
    scheduler_interval_seconds: float = 300


@lru_cache
def get_settings() -> Settings:
    return Settings()
