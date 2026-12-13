"""Dev tool (run once, output committed): cover photos for the extra homes.

    python -m seed.tools.build_extra_home_photos

The first 60 homes used up most cover ("hero") photos of seed/photos.json, so the 30
extra homes (seed/generate.py generate_extra) get their own: 6 per theme, never a photo
that is already in another manifest. Writes seed/photos_extra.json, which was then
curated by hand like photos.json (11 off-theme results removed: a flag, logs, a pumpkin,
a gondola, people, ...).
"""

import json
import re
from pathlib import Path

from seed.tools.build_offering_photos import fetch, write_manifest

SEED_DIR = Path(__file__).resolve().parents[1]
OUT = SEED_DIR / "photos_extra.json"
PER_THEME = 6
QUERIES = {
    "hero:beach": ["beach house", "beach hut", "seaside cottage", "coastal house"],
    "hero:pool": ["swimming pool villa", "pool house", "resort pool"],
    "hero:mountain": ["mountain cabin", "chalet", "alpine house", "log cabin"],
    "hero:lake": ["lake house", "lakeside cabin", "house by the lake"],
    "hero:forest": ["cabin woods", "forest cabin", "treehouse", "cabin in the forest"],
    "hero:countryside": ["farmhouse", "country house", "barn house", "cottage garden"],
    "hero:city": ["apartment building", "townhouse", "modern house", "loft apartment"],
}
# people, interiors and other subjects that don't work as a home's cover photo
REJECT = re.compile(
    r"\b(girl|boy|man|men|woman|women|people|person|child|kid|baby|couple|family|portrait|"
    r"restaurant|food|coffee|dog|cat|car|laptop|office|wedding|selfie|hand|feet|model|"
    r"bedroom|kitchen|bathroom|sofa|interior|church|cathedral|castle|bridge)\b",
    re.I,
)


def used_ids() -> set[str]:
    """Openverse ids already in another manifest (keys end in '<openverse id>.jpg')."""
    ids = set()
    for name in ("photos.json", "offering_photos.json"):
        for p in json.loads((SEED_DIR / name).read_text())["photos"]:
            ids.add(Path(p["key"]).stem)
    return ids


def main() -> None:
    photos = fetch(QUERIES, PER_THEME, "seed/", REJECT, exclude=used_ids(), pages=2)
    write_manifest(OUT, photos)


if __name__ == "__main__":
    main()
