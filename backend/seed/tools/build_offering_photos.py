"""Dev tool (run once, output committed): CC0 photos for experiences and services.

    python -m seed.tools.build_offering_photos

Same source and rules as build_photo_manifest: Openverse, StockSnap, CC0 only
(public-domain dedication: free for any use, no attribution required; creator and
landing page are still recorded for the credits page). Writes seed/offering_photos.json
in the format of seed/photos.json, grouped by offering category.
"""

import json
import re
import time
from pathlib import Path

import httpx

API = "https://api.openverse.org/v1/images/"
PER_GROUP = 8
# group -> search queries (first landscape results are taken, in order)
QUERIES = {
    "exp:food": ["street food", "indian food", "cooking class"],
    "exp:heritage": ["temple architecture", "palace", "old fort"],
    "exp:outdoors": ["hiking trail mountains", "kayak", "boat river"],
    "exp:wellness": ["yoga", "meditation"],
    "exp:art": ["pottery", "painting art", "craft"],
    "svc:chef": ["chef cooking", "plated dish", "kitchen chef"],
    "svc:photo": ["photographer camera", "camera lens"],
    "svc:massage": ["massage", "spa"],
    "svc:beauty": ["makeup", "hair salon"],
    "svc:fitness": ["fitness workout", "gym training"],
}
# off-theme results seen in a first run (and anything clearly not in India)
REJECT = re.compile(
    r"\b(clown|bouquet|family|child|banana|traintracks|chicken|sichuan|dujiangyan)", re.I
)
OUT = Path(__file__).resolve().parents[1] / "offering_photos.json"


def fetch(
    queries: dict[str, list[str]],
    per_group: int,
    key_prefix: str,
    reject: re.Pattern[str],
    exclude: set[str] = frozenset(),
    pages: int = 1,
) -> list[dict]:
    """Up to `per_group` landscape CC0 StockSnap photos per group, in seed-manifest format.
    `exclude` holds Openverse ids already used elsewhere (never picked twice)."""
    seen = set(exclude)
    photos = []
    # IPv4 only: Docker's default network has no IPv6 route.
    transport = httpx.HTTPTransport(local_address="0.0.0.0", retries=3)
    with httpx.Client(
        timeout=30, transport=transport, headers={"User-Agent": "clonebnb-seed-tool"}
    ) as client:
        for group, group_queries in queries.items():
            taken = 0
            for q, page in ((q, pg) for q in group_queries for pg in range(1, pages + 1)):
                if taken >= per_group:
                    break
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
                    w, h = item["width"] or 0, item["height"] or 1
                    if (
                        item["id"] in seen
                        or w < h
                        or taken >= per_group
                        or reject.search(item["title"] or "")
                    ):
                        continue
                    seen.add(item["id"])
                    taken += 1
                    photos.append(
                        {
                            "key": f"{key_prefix}{item['id']}.jpg",
                            "url": item["url"],
                            "groups": [group],
                            "title": item["title"],
                            "creator": item["creator"],
                            "landing": item["foreign_landing_url"],
                            "license": item["license"],
                            "width": 960,
                            "height": round(960 * h / w),
                        }
                    )
                time.sleep(3.5)  # stay well under the anonymous rate limit
            print(f"{group}: {taken}")
    return photos


def write_manifest(out: Path, photos: list[dict]) -> None:
    manifest = {
        "source": "StockSnap.io via Openverse (api.openverse.org)",
        "license": "CC0 1.0 — no attribution required; credits kept anyway",
        "photos": photos,
    }
    out.write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {len(photos)} photos to {out}")


def main() -> None:
    write_manifest(OUT, fetch(QUERIES, PER_GROUP, "seed/offerings/", REJECT))


if __name__ == "__main__":
    main()
