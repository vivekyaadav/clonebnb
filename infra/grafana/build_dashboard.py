"""Builds infra/grafana/dashboards/clonebnb.json (the provisioned Grafana dashboard).

Run: python3 infra/grafana/build_dashboard.py  (stdlib only). Edit panels here, not in
the JSON; Grafana shows the dashboard read-only.
"""

import json
from pathlib import Path

OUT = Path(__file__).parent / "dashboards" / "clonebnb.json"
DS = {"type": "prometheus", "uid": "prometheus"}
panels, y = [], 0
pid = 0


def nid():
    global pid
    pid += 1
    return pid


def row(title):
    global y
    panels.append(
        {
            "type": "row",
            "title": title,
            "id": nid(),
            "collapsed": False,
            "gridPos": {"h": 1, "w": 24, "x": 0, "y": y},
            "panels": [],
        }
    )
    y += 1


def ts(title, targets, x, w, h=8, unit="short", desc="", stack=False, bars=False):
    p = {
        "type": "timeseries",
        "title": title,
        "id": nid(),
        "datasource": DS,
        "description": desc,
        "gridPos": {"h": h, "w": w, "x": x, "y": y},
        "fieldConfig": {
            "defaults": {
                "unit": unit,
                "custom": {
                    "drawStyle": "bars" if bars else "line",
                    "fillOpacity": 60 if bars else 12,
                    "lineWidth": 2,
                    "showPoints": "auto",
                    "stacking": {"mode": "normal" if stack else "none"},
                },
            },
            "overrides": [],
        },
        "options": {
            "legend": {"displayMode": "list", "placement": "bottom"},
            "tooltip": {"mode": "multi", "sort": "desc"},
        },
        "targets": [
            {"datasource": DS, "expr": expr, "legendFormat": legend, "refId": chr(65 + i)}
            for i, (expr, legend) in enumerate(targets)
        ],
    }
    panels.append(p)


def stat(title, expr, x, w, unit="short", desc="", thresholds=None, mappings=None, decimals=None):
    d = {
        "unit": unit,
        "thresholds": {
            "mode": "absolute",
            "steps": thresholds or [{"color": "green", "value": None}],
        },
    }
    if mappings:
        d["mappings"] = mappings
    if decimals is not None:
        d["decimals"] = decimals
    panels.append(
        {
            "type": "stat",
            "title": title,
            "id": nid(),
            "datasource": DS,
            "description": desc,
            "gridPos": {"h": 4, "w": w, "x": x, "y": y},
            "fieldConfig": {"defaults": d, "overrides": []},
            "options": {
                "colorMode": "background",
                "graphMode": "area",
                "reduceOptions": {"calcs": ["lastNotNull"]},
                "textMode": "value",
            },
            "targets": [{"datasource": DS, "expr": expr, "refId": "A"}],
        }
    )


API = "clonebnb_http_requests_total"
row("Overview")
stat(
    "Requests / s (gateway)",
    "sum(rate(caddy_http_request_duration_seconds_count[5m]))",
    0,
    4,
    "reqps",
    decimals=2,
)
stat(
    "API 5xx ratio",
    f'(sum(rate({API}{{status=~"5.."}}[5m])) or vector(0)) / clamp_min(sum(rate({API}[5m])), 1e-9)',
    4,
    4,
    "percentunit",
    thresholds=[
        {"color": "green", "value": None},
        {"color": "orange", "value": 0.01},
        {"color": "red", "value": 0.05},
    ],
    decimals=2,
)
stat(
    "API p95 latency",
    "histogram_quantile(0.95, sum by (le) (rate(clonebnb_http_request_duration_seconds_bucket[5m])))",
    8,
    4,
    "s",
    thresholds=[
        {"color": "green", "value": None},
        {"color": "orange", "value": 0.25},
        {"color": "red", "value": 1},
    ],
)
stat(
    "Elasticsearch",
    'max(elasticsearch_cluster_health_status{color="green"}) * 2 + max(elasticsearch_cluster_health_status{color="yellow"})',
    12,
    4,
    mappings=[
        {
            "type": "value",
            "options": {
                "2": {"text": "green", "color": "green"},
                "1": {"text": "yellow", "color": "yellow"},
                "0": {"text": "red", "color": "red"},
            },
        }
    ],
    thresholds=[
        {"color": "red", "value": None},
        {"color": "yellow", "value": 1},
        {"color": "green", "value": 2},
    ],
    desc="Cluster health from the elasticsearch exporter",
)
stat(
    "Live SSE streams",
    "sum(clonebnb_sse_connections)",
    16,
    4,
    desc="Open notification streams (browsers with the bell)",
)
stat(
    "Outbox backlog",
    "sum(clonebnb_outbox_backlog)",
    20,
    4,
    desc="Rows written but not yet published to Kafka, all services",
    thresholds=[
        {"color": "green", "value": None},
        {"color": "orange", "value": 50},
        {"color": "red", "value": 500},
    ],
)
y += 4

row("HTTP API")
ts("Requests / s by service", [(f"sum by (job) (rate({API}[5m]))", "{{job}}")], 0, 8, unit="reqps")
ts(
    "p95 latency by service",
    [
        (
            "histogram_quantile(0.95, sum by (job, le) (rate(clonebnb_http_request_duration_seconds_bucket[5m])))",
            "{{job}}",
        )
    ],
    8,
    8,
    unit="s",
)
ts(
    "Responses by status class",
    [
        (
            f'sum by (status) (label_replace(rate({API}[5m]), "status", "${{1}}xx", "status", "(.).."))',
            "{{status}}",
        )
    ],
    16,
    8,
    unit="reqps",
    stack=True,
)
y += 8
panels.append(
    {
        "type": "table",
        "title": "Busiest routes (last 15m)",
        "id": nid(),
        "datasource": DS,
        "gridPos": {"h": 8, "w": 24, "x": 0, "y": y},
        "targets": [
            {
                "datasource": DS,
                "expr": f"topk(12, sum by (job, method, route) (increase({API}[15m])))",
                "format": "table",
                "instant": True,
                "refId": "A",
            }
        ],
        "transformations": [
            {
                "id": "organize",
                "options": {"excludeByName": {"Time": True}, "renameByName": {"Value": "requests"}},
            }
        ],
        "fieldConfig": {"defaults": {"decimals": 0}, "overrides": []},
        "options": {"sortBy": [{"displayName": "requests", "desc": True}]},
    }
)
y += 8

row("Bookings (optimistic locking)")
ts(
    "Booking requests by outcome",
    [("sum by (outcome) (increase(clonebnb_bookings_total[$__rate_interval]))", "{{outcome}}")],
    0,
    12,
    bars=True,
    stack=True,
    desc="confirmed / replayed (idempotency key) / conflict (409 dates taken) / declined (402) / rejected",
)
ts(
    "Calendar version conflicts (retries)",
    [("sum(increase(clonebnb_booking_lock_retries_total[$__rate_interval]))", "retries")],
    12,
    12,
    bars=True,
    desc="Times a booking re-read the calendar because listing_calendar.version changed under it",
)
y += 8

row("Event pipeline (outbox → Kafka → consumers)")
ts(
    "Events published / s",
    [("sum by (job, topic) (rate(clonebnb_outbox_published_total[5m]))", "{{job}} → {{topic}}")],
    0,
    8,
    unit="ops",
)
ts(
    "Events consumed / s by outcome",
    [("sum by (job, outcome) (rate(clonebnb_events_consumed_total[5m]))", "{{job}} {{outcome}}")],
    8,
    8,
    unit="ops",
)
ts(
    "Consumer lag (messages)",
    [("sum by (consumergroup, topic) (kafka_consumergroup_lag)", "{{consumergroup}} / {{topic}}")],
    16,
    8,
    desc="From the Kafka exporter: how far each consumer group is behind",
)
y += 8
ts("Outbox backlog by service", [("clonebnb_outbox_backlog", "{{job}}")], 0, 12)
ts(
    "Dead-lettered events",
    [
        (
            'sum by (job, topic) (increase(clonebnb_events_consumed_total{outcome="dlq"}[$__rate_interval])) or vector(0)',
            "{{job}} {{topic}}",
        )
    ],
    12,
    12,
    bars=True,
)
y += 8

row("Search (Elasticsearch)")
ts(
    "Search p95 latency",
    [
        (
            'histogram_quantile(0.95, sum by (le) (rate(clonebnb_http_request_duration_seconds_bucket{job="search"}[5m])))',
            "p95",
        ),
        (
            'histogram_quantile(0.5, sum by (le) (rate(clonebnb_http_request_duration_seconds_bucket{job="search"}[5m])))',
            "p50",
        ),
    ],
    0,
    8,
    unit="s",
)
ts(
    "Documents in listings index",
    [("sum by (index) (elasticsearch_indices_docs_primary)", "{{index}}")],
    8,
    8,
)
ts(
    "JVM heap used by node",
    [('elasticsearch_jvm_memory_used_bytes{area="heap"}', "{{name}}")],
    16,
    8,
    unit="bytes",
)
y += 8

dash = {
    "title": "clonebnb overview",
    "uid": "clonebnb-overview",
    "tags": ["clonebnb"],
    "timezone": "browser",
    "schemaVersion": 41,
    "version": 1,
    "refresh": "30s",
    "time": {"from": "now-1h", "to": "now"},
    "panels": panels,
    "templating": {"list": []},
    "annotations": {"list": []},
    "editable": False,
}
OUT.write_text(json.dumps(dash, indent=2) + "\n")
print(len(panels), "panels")
