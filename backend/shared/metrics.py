"""Prometheus metrics shared by every service.

Each service runs in its own container, so metrics carry no service label: Prometheus
adds `job` (the service) when it scrapes. They are served by prometheus_client's own
HTTP server on METRICS_PORT (9000 in Compose), a port the Caddy gateway never routes
to, so /metrics is reachable only inside the Docker network. METRICS_PORT=0 (the
default, used by tests) serves nothing; the counters still work.

Names follow Prometheus conventions: `_total` counters, `_seconds` histograms.
"""

import logging
import time

from prometheus_client import Counter, Gauge, Histogram, start_http_server
from starlette.types import ASGIApp, Message, Receive, Scope, Send

log = logging.getLogger(__name__)

HTTP_REQUESTS = Counter(
    "clonebnb_http_requests_total", "HTTP requests handled", ["method", "route", "status"]
)
HTTP_LATENCY = Histogram(
    "clonebnb_http_request_duration_seconds",
    "Time to produce a response (streaming responses excluded)",
    ["method", "route"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5),
)
OUTBOX_PUBLISHED = Counter(
    "clonebnb_outbox_published_total", "Outbox rows published to Kafka", ["topic"]
)
OUTBOX_BACKLOG = Gauge(
    "clonebnb_outbox_backlog", "Outbox rows not yet published (as of the last relay poll)"
)
EVENTS_CONSUMED = Counter(
    "clonebnb_events_consumed_total",
    "Kafka events handled by a consumer, by outcome (processed | duplicate | dlq)",
    ["topic", "outcome"],
)

_started = False


def start_metrics_server(port: int) -> None:
    """Serve /metrics on `port` once per process (0 = disabled)."""
    global _started
    if port and not _started:
        start_http_server(port)
        _started = True
        log.info("metrics on :%d/metrics", port)


class MetricsMiddleware:
    """Counts requests and times them per route *template* (`/listings/{listing_id}`,
    not each id) so label cardinality stays small. Unmatched paths are grouped as
    "unmatched". Event streams (SSE) are counted but not timed: they stay open for minutes.
    """

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        start = time.perf_counter()
        status = {"code": 500, "streaming": False}

        async def send_wrapper(message: Message) -> None:
            if message["type"] == "http.response.start":
                status["code"] = message["status"]
                headers = dict(message.get("headers") or [])
                status["streaming"] = headers.get(b"content-type", b"").startswith(
                    b"text/event-stream"
                )
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            route = scope.get("route")
            template = getattr(route, "path", None) or "unmatched"
            if not template.endswith("/healthz"):  # health checks would drown the rest
                method = scope["method"]
                HTTP_REQUESTS.labels(method, template, str(status["code"])).inc()
                if not status["streaming"]:
                    HTTP_LATENCY.labels(method, template).observe(time.perf_counter() - start)
