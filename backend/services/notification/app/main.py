from shared.app import create_app, database_lifespan

from .settings import API_PREFIX, get_settings

settings = get_settings()

app = create_app(
    service_name=settings.service_name,
    api_prefix=API_PREFIX,
    log_level=settings.log_level,
    lifespan=database_lifespan(settings),
)
