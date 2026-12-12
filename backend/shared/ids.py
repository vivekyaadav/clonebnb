"""ID generation. UUIDv7 is time-ordered, so new rows append to B-tree indexes
instead of scattering like UUIDv4, and IDs sort roughly by creation time."""

import uuid


def new_id() -> str:
    return str(uuid.uuid7())
