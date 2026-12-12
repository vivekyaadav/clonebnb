"""Regenerate docs/CREDITS.md from seed/photos.json (python -m seed.tools.write_credits)."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
MANIFEST = Path(__file__).resolve().parents[1] / "photos.json"
# Repo root on the host; "/" in the test container, where compose mounts docs/ at /docs.
OUT = ROOT / "docs/CREDITS.md"


def render() -> str:
    data = json.loads(MANIFEST.read_text())
    lines = [
        "# Photo credits",
        "",
        f"All {len(data['photos'])} seed photos: {data['source']}. License: {data['license']}.",
        "Generated from `backend/seed/photos.json` by `python -m seed.tools.write_credits`.",
        "",
        "| # | Title | Creator | Source image URL | Source page | License |",
        "|---|---|---|---|---|---|",
    ]
    for i, p in enumerate(data["photos"], 1):
        title = (p["title"] or "").replace("|", "/")
        cells = [str(i), title, p["creator"] or "", p["url"], p["landing"], p["license"].upper()]
        lines.append("| " + " | ".join(cells) + " |")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    OUT.write_text(render())
    print(f"wrote {OUT}")
