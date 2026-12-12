from functools import lru_cache

from shared.config import DatabaseSettings

API_PREFIX = "/api/notifications"


class Settings(DatabaseSettings):
    service_name: str = "notification"
    database_path: str = "/data/notifications.db"
    outbox_relay_enabled: bool = False  # consumes events, never produces them


@lru_cache
def get_settings() -> Settings:
    return Settings()
