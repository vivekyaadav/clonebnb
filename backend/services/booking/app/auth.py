from shared.auth import build_auth_dependencies

from .settings import get_settings

get_optional_user, get_current_user, require_role = build_auth_dependencies(get_settings)
