"""Elasticsearch index definition + bootstrap, shared by search and search-ingestion.

The physical index is versioned (`listings_v1`) and always read/written through the
alias `listings`, so a future mapping change can build `listings_v2` alongside and
swap the alias atomically. We talk to ES over its REST API with httpx (no client
library: the few calls we need are plain JSON).
"""

import logging

import httpx

log = logging.getLogger(__name__)

INDEX = "listings_v1"
ALIAS = "listings"

MAPPINGS = {
    "dynamic": "strict",  # a typo in a field name fails loudly instead of creating a field
    "properties": {
        "listing_id": {"type": "keyword"},  # sort tie-breaker (sorting on _id is discouraged)
        "host_id": {"type": "keyword"},
        "host_name": {"type": "keyword", "index": False},
        "title": {"type": "text", "analyzer": "english"},
        "description": {"type": "text", "analyzer": "english"},
        "property_type": {"type": "keyword"},
        "room_type": {"type": "keyword"},
        "city": {"type": "keyword", "fields": {"text": {"type": "text"}}},
        "state": {"type": "keyword", "fields": {"text": {"type": "text"}}},
        "country": {"type": "keyword", "fields": {"text": {"type": "text"}}},
        "amenities": {"type": "keyword"},
        "categories": {"type": "keyword"},
        "location": {"type": "geo_point"},
        "lat": {"type": "double", "index": False},
        "lng": {"type": "double", "index": False},
        "price_per_night": {"type": "long"},
        "cleaning_fee": {"type": "long", "index": False},
        "currency": {"type": "keyword", "index": False},
        "max_guests": {"type": "integer"},
        "bedrooms": {"type": "integer"},
        "beds": {"type": "integer"},
        "bathrooms": {"type": "float"},
        "min_nights": {"type": "integer"},
        "rating_avg": {"type": "float"},
        "review_count": {"type": "integer"},
        "is_superhost": {"type": "boolean"},
        "status": {"type": "keyword"},
        "photos": {"type": "object", "enabled": False},  # returned, never searched
        # Booked stays as half-open date ranges [check_in, check_out).
        "unavailable": {"type": "date_range", "format": "yyyy-MM-dd"},
        # Bookkeeping for idempotent, ordered ingestion (see ADR 0008).
        "listing_version": {"type": "long"},
        "bookings": {"type": "object", "enabled": False},
    },
}


def index_body(replicas: int) -> dict:
    return {
        "settings": {"number_of_shards": 1, "number_of_replicas": replicas},
        "mappings": MAPPINGS,
    }


async def ensure_index(
    client: httpx.AsyncClient, *, index: str = INDEX, alias: str = ALIAS, replicas: int = 0
) -> bool:
    """Create `index` with the mapping and point `alias` at it. Idempotent and safe
    to race (two workers starting at once). Returns True if this call created the index."""
    created = False
    r = await client.head(f"/{index}")
    if r.status_code == 404:
        r = await client.put(f"/{index}", json=index_body(replicas))
        if r.status_code == 400 and "resource_already_exists" in r.text:
            pass  # someone else created it first
        else:
            r.raise_for_status()
            created = True
            log.info("created index %s", index)
    else:
        r.raise_for_status()
    r = await client.head(f"/_alias/{alias}")
    if r.status_code == 404:
        r = await client.post(
            "/_aliases", json={"actions": [{"add": {"index": index, "alias": alias}}]}
        )
        r.raise_for_status()
        log.info("alias %s -> %s", alias, index)
    return created
