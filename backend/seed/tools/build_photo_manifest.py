"""Dev tool (run once, output committed): query Openverse for CC0 photos from
StockSnap and write seed/photos_raw.json for manual curation.

    python -m seed.tools.build_photo_manifest

Only CC0 (public-domain dedication) images are kept: free for any use, no
attribution required. We still record creator + landing page for credits.
"""

import json
import re
import time
from pathlib import Path

import httpx

API = "https://api.openverse.org/v1/images/"
QUERIES = {
    "exterior": [
        "house",
        "home exterior",
        "cabin",
        "cottage",
        "villa",
        "beach house",
        "farmhouse",
        "lake house",
        "mountain cabin",
        "tiny house",
        "pool backyard",
        "modern house",
        "apartment building",
    ],
    "bedroom": ["bedroom", "bed pillows"],
    "living": ["living room", "sofa interior", "fireplace"],
    "kitchen": ["kitchen interior", "dining room"],
    "bathroom": ["bathroom", "bathtub"],
    "view": ["beach", "mountain view", "lake", "balcony view", "forest", "pool"],
}
# drop photos whose titles suggest people, food or unrelated subjects
REJECT = re.compile(
    r"\b(girl|boy|man|men|woman|women|people|person|child|kid|baby|couple|family|portrait|"
    r"restaurant|food|coffee|dog|cat|car|laptop|office|wedding|selfie|hand|feet|model)\b",
    re.I,
)
OUT = Path(__file__).resolve().parents[1] / "photos_raw.json"


def main() -> None:
    seen: set[str] = set()
    photos = []
    with httpx.Client(timeout=30, headers={"User-Agent": "clonebnb-seed-tool"}) as client:
        for kind, queries in QUERIES.items():
            for q, page in ((q, page) for q in queries for page in (1, 2)):
                # anonymous Openverse access allows page_size <= 20
                r = client.get(
                    API,
                    params={
                        "q": q,
                        "source": "stocksnap",
                        "license": "cc0",
                        "page_size": 20,
                        "page": page,
                    },
                )
                if r.status_code == 400:  # past the last page
                    continue
                r.raise_for_status()
                for item in r.json()["results"]:
                    if item["id"] in seen or REJECT.search(item["title"] or ""):
                        continue
                    if (item["width"] or 0) < (item["height"] or 1):  # landscape only
                        continue
                    seen.add(item["id"])
                    photos.append(
                        {
                            "openverse_id": item["id"],
                            "kind": kind,
                            "query": q,
                            "title": item["title"],
                            "url": item["url"],
                            "landing": item["foreign_landing_url"],
                            "creator": item["creator"],
                            "license": item["license"],
                        }
                    )
                time.sleep(3.5)  # stay well under the anonymous rate limit
    OUT.write_text(json.dumps(photos, indent=1))
    print(f"wrote {len(photos)} photos to {OUT}")


if __name__ == "__main__":
    main()
