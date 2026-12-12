#!/usr/bin/env bash
# Creates .env from .env.example with fresh random secrets. Never overwrites.
set -euo pipefail
cd "$(dirname "$0")/../.."
[ -f .env ] && { echo ".env exists, leaving it alone"; exit 0; }
hex() { openssl rand -hex "$1"; }
sed -e "s/^JWT_SECRET=.*/JWT_SECRET=$(hex 32)/" \
    -e "s/^GARAGE_RPC_SECRET=.*/GARAGE_RPC_SECRET=$(hex 32)/" \
    -e "s/^GARAGE_ADMIN_TOKEN=.*/GARAGE_ADMIN_TOKEN=$(hex 32)/" \
    -e "s/^S3_ACCESS_KEY_ID=.*/S3_ACCESS_KEY_ID=GK$(hex 12)/" \
    -e "s/^S3_SECRET_ACCESS_KEY=.*/S3_SECRET_ACCESS_KEY=$(hex 32)/" \
    -e "s/^IMGPROXY_KEY=.*/IMGPROXY_KEY=$(hex 32)/" \
    -e "s/^IMGPROXY_SALT=.*/IMGPROXY_SALT=$(hex 32)/" \
    .env.example > .env
chmod 600 .env
echo "wrote .env with generated secrets"
