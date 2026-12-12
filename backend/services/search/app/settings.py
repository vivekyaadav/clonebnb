from functools import lru_cache

from shared.config import BaseServiceSettings

API_PREFIX = "/api/search"


class Settings(BaseServiceSettings):
    service_name: str = "search"
    elasticsearch_url: str = "http://elasticsearch:9200"


@lru_cache
def get_settings() -> Settings:
    return Settings()
