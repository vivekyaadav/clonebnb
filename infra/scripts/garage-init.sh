#!/usr/bin/env bash
# Idempotent Garage bootstrap: assign the single node a layout, create the photos
# bucket and import the access key from .env. Garage's image has no shell, so we
# drive its CLI through `docker compose exec`.
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a; source .env; set +a
dc() { docker compose -f infra/docker-compose.yml --env-file .env "$@"; }
g() { dc exec -T garage /garage "$@"; }

for _ in $(seq 1 30); do g status >/dev/null 2>&1 && break; sleep 1; done

if g layout show 2>/dev/null | grep -q "No nodes currently have a role"; then
  node_id=$(g node id -q | cut -d@ -f1)
  g layout assign -z dc1 -c 10G "$node_id"
  g layout apply --version 1
fi

g bucket info "$S3_BUCKET" >/dev/null 2>&1 || g bucket create "$S3_BUCKET"
g key info "$S3_ACCESS_KEY_ID" >/dev/null 2>&1 || \
  g key import --yes -n clonebnb-app "$S3_ACCESS_KEY_ID" "$S3_SECRET_ACCESS_KEY"
g bucket allow --read --write --owner "$S3_BUCKET" --key "$S3_ACCESS_KEY_ID" >/dev/null
echo "garage ready: bucket=$S3_BUCKET key=$S3_ACCESS_KEY_ID"
