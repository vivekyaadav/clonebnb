from functools import lru_cache

from shared.config import DatabaseSettings

API_PREFIX = "/api/property"
TOPIC = "property-events"


class Settings(DatabaseSettings):
    service_name: str = "property"
    database_path: str = "/data/properties.db"


@lru_cache
def get_settings() -> Settings:
    return Settings()
