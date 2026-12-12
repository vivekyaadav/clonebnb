"""Test-wide setup: a JWT secret so Settings() validates without a real .env."""

import os

os.environ.setdefault("JWT_SECRET", "test-secret-test-secret-test-secret-0123")
