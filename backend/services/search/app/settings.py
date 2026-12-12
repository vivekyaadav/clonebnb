from functools import lru_cache

from shared.config import BaseServiceSettings
from shared.es import ALIAS

API_PREFIX = "/api/search"


class Settings(BaseServiceSettings):
    service_name: str = "search"
    elasticsearch_url: str = "http://elasticsearch:9200"
    es_alias: str = ALIAS  # always read through the alias, never the versioned index


@lru_cache
def get_settings() -> Settings:
    return Settings()
