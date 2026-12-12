from alembic import context

from services.notification.app.models import Base
from services.notification.app.settings import Settings
from shared.migrations import run_alembic_env

# Settings() is built lazily here (not get_settings) so tests can override the path
# via config.attributes without needing every env var.
default_path = context.config.attributes.get("db_path") or Settings().database_path
run_alembic_env(context, Base.metadata, default_path)
