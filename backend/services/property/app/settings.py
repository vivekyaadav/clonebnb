from functools import lru_cache

from shared.config import DatabaseSettings

API_PREFIX = "/api/property"
TOPIC = "property-events"
BOOKING_TOPIC = "booking-events"


class Settings(DatabaseSettings):
    service_name: str = "property"
    database_path: str = "/data/properties.db"

    # Garage (S3-compatible). Photos live in a private bucket; browsers read them
    # through imgproxy, never directly.
    s3_endpoint: str = "http://garage:3900"
    s3_region: str = "garage"
    s3_bucket: str = "clonebnb-photos"
    s3_access_key_id: str = ""
    s3_secret_access_key: str = ""

    # booking-events consumer (review eligibility); off in unit tests.
    consumer_enabled: bool = True
    consumer_group: str = "property-service"

    # Auth cookie: Secure only when served over HTTPS (behind Cloudflare in production).
    auth_cookie_secure: bool = False

    # Google sign-in (OAuth 2.0 / OpenID Connect). Off unless both are set.
    google_client_id: str = ""
    google_client_secret: str = ""

    @property
    def google_enabled(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)


@lru_cache
def get_settings() -> Settings:
    return Settings()
