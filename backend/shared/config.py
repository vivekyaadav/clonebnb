"""Base settings shared by every service, read from environment variables."""

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class BaseServiceSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore")

    service_name: str = "clonebnb"
    log_level: str = "INFO"

    # Auth (mocked login, but tokens are real HS256 JWTs verified by every service).
    jwt_secret: str = Field(min_length=32)
    jwt_issuer: str = "clonebnb"
    jwt_audience: str = "clonebnb-api"
    jwt_ttl_seconds: int = 60 * 60 * 24 * 7

    kafka_bootstrap: str = "kafka:9092"

    # Prometheus /metrics port (internal only; 0 = off, e.g. in tests). See shared/metrics.py.
    metrics_port: int = 0


class DatabaseSettings(BaseServiceSettings):
    """Settings for services that own a SQLite database and an outbox."""

    database_path: str
    outbox_relay_enabled: bool = True
    outbox_poll_interval_seconds: float = 0.5
