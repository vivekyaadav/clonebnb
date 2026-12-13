"""Regenerate docs/CREDITS.md from the seed photo manifests (python -m seed.tools.write_credits)."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SEED = Path(__file__).resolve().parents[1]
# homes, the extra homes' covers, then experiences and services
MANIFESTS = [SEED / "photos.json", SEED / "photos_extra.json", SEED / "offering_photos.json"]
# Repo root on the host; "/" in the test container, where compose mounts docs/ at /docs.
OUT = ROOT / "docs/CREDITS.md"


def render() -> str:
    manifests = [json.loads(m.read_text()) for m in MANIFESTS]
    photos = [p for data in manifests for p in data["photos"]]
    data = manifests[0]  # all manifests share one source and license
    lines = [
        "# Photo credits",
        "",
        f"All {len(photos)} seed photos: {data['source']}. License: {data['license']}.",
        "Generated from `backend/seed/photos.json`, `photos_extra.json` and `offering_photos.json`",
        "by `python -m seed.tools.write_credits`.",
        "",
        "| # | Title | Creator | Source image URL | Source page | License |",
        "|---|---|---|---|---|---|",
    ]
    for i, p in enumerate(photos, 1):
        title = (p["title"] or "").replace("|", "/")
        cells = [str(i), title, p["creator"] or "", p["url"], p["landing"], p["license"].upper()]
        lines.append("| " + " | ".join(cells) + " |")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    OUT.write_text(render())
    print(f"wrote {OUT}")
