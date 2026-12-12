from shared.app import create_app, database_lifespan
from shared.outbox import key_by_aggregate

from .models import Outbox
from .routes import router
from .settings import API_PREFIX, TOPIC, get_settings

settings = get_settings()

app = create_app(
    service_name=settings.service_name,
    api_prefix=API_PREFIX,
    log_level=settings.log_level,
    lifespan=database_lifespan(settings, outbox_model=Outbox, topic=TOPIC, key_fn=key_by_aggregate),
)
app.include_router(router)
