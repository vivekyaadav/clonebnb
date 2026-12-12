"""Docker healthcheck: exit 0 if GET http://localhost:8000<path> returns 200."""

import sys
import urllib.request

try:
    with urllib.request.urlopen(f"http://localhost:8000{sys.argv[1]}", timeout=2) as r:
        sys.exit(0 if r.status == 200 else 1)
except Exception:
    sys.exit(1)
