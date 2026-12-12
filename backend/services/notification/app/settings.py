from functools import lru_cache

from shared.config import DatabaseSettings

API_PREFIX = "/api/notifications"
TOPICS = ("booking-events", "property-events")


class Settings(DatabaseSettings):
    service_name: str = "notification"
    database_path: str = "/data/notifications.db"
    outbox_relay_enabled: bool = False  # consumes events, never produces them

    consumer_enabled: bool = True
    consumer_group: str = "notification-service"

    # Mock email: Mailpit catches everything (UI on port 8025). Empty host = no mail.
    smtp_host: str = ""
    smtp_port: int = 1025
    mail_from: str = "clonebnb <no-reply@clonebnb.test>"
    sse_ping_seconds: float = 15.0


@lru_cache
def get_settings() -> Settings:
    return Settings()
