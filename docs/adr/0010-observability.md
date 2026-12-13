# ADR 0010: Metrics and dashboards (Prometheus + Grafana)

## Context
The stack has five services, a gateway, Kafka and a 3-node Elasticsearch cluster. Logs
answer "what happened to this request", but not "is booking healthy right now" or "is the
search index keeping up". We want a few numbers that show each part of the design working:
optimistic locking, the outbox, the consumers and the search cluster.

## Decision
- **Pull model with Prometheus** (v3.17, 7-day retention) and **Grafana** (13.3) with the
  data source and one dashboard ("clonebnb overview") provisioned from files in
  `infra/grafana/`, read-only in the UI. The dashboard JSON is generated, not hand-edited.
- **Service metrics with `prometheus-client`** (`backend/shared/metrics.py`), on a
  separate port (`METRICS_PORT=9000`) instead of a route on the API:
  - the gateway only forwards `/api/<service>/*`, and `:9000` is never published, so
    metrics are reachable only on the Docker network;
  - the search-ingestion worker has no HTTP server and uses the same mechanism.
- **What is measured:**
  - HTTP: `clonebnb_http_requests_total{method,route,status}` and a latency histogram,
    from an ASGI middleware. The `route` label is the route *template*
    (`/listings/{listing_id}`) and unmatched paths are `unmatched`, so label cardinality
    stays bounded. `/healthz` is skipped; SSE responses are counted but not timed.
  - Booking: `clonebnb_bookings_total{outcome}` (confirmed, replayed, conflict, declined,
    rejected) and `clonebnb_booking_lock_retries_total`: every time step 4 of the booking
    algorithm finds the calendar version changed and retries.
  - Events: `clonebnb_outbox_published_total{topic}`, `clonebnb_outbox_backlog` (rows not
    yet published), `clonebnb_events_consumed_total{topic,outcome}` (processed, duplicate,
    dlq, ...) counted after the offset commit.
  - Notifications: `clonebnb_sse_connections` (open streams).
  - The Prometheus job name is the service, so metrics carry no service label of their own.
- **Infrastructure via exporters:** Caddy's built-in `metrics` on an internal `:9180` site
  (the admin API stays off), `elasticsearch-exporter` (cluster health, docs, JVM heap) and
  `kafka-exporter` (consumer-group lag).
- **Access:** Grafana is published on the VM (`GRAFANA_PORT`, default 3001) with a generated
  admin password and sign-up off. It is not routed through the Cloudflare Tunnel.

## Consequences
- With several worker processes per service the counters would need prometheus-client's
  multiprocess mode. Each service runs one Uvicorn process, so plain in-process metrics
  are correct; revisit if workers are added.
- Counters reset when a container restarts; `rate()` / `increase()` handle that.
- About 470 MB extra RAM (Grafana ~330 MB, Prometheus ~100 MB, exporters ~40 MB).
- No alerting rules yet; the dashboard thresholds (5xx ratio, p95, outbox backlog) are
  where alerts would start.
