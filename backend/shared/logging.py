"""Minimal, consistent log format across services."""

import logging


def configure_logging(service_name: str, level: str = "INFO") -> None:
    logging.basicConfig(
        level=level.upper(),
        format=f"%(asctime)s %(levelname)s [{service_name}] %(name)s: %(message)s",
        force=True,
    )
