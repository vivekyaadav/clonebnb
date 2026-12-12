#!/bin/sh
# Container entrypoint: run the service's migrations (if it owns a DB), then serve.
# Usage: start.sh <service>   e.g. start.sh property
set -eu
svc="$1"
ini="services/$svc/alembic.ini"
if [ -f "$ini" ]; then
  alembic -c "$ini" upgrade head
fi
exec uvicorn "services.$svc.app.main:app" --host 0.0.0.0 --port 8000 \
  --proxy-headers --forwarded-allow-ips='*' --no-access-log
