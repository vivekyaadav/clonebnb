import json

from seed.tools.write_credits import MANIFESTS, OUT


def test_every_photo_source_url_is_credited():
    credits = OUT.read_text()
    for manifest in MANIFESTS:
        for p in json.loads(manifest.read_text())["photos"]:
            assert p["url"] in credits and p["landing"] in credits
