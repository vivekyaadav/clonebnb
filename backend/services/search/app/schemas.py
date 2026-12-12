from pydantic import BaseModel


class SearchPhoto(BaseModel):
    id: str
    object_key: str
    width: int
    height: int


class SearchListing(BaseModel):
    """Same shape as the property service's ListingCard, plus stay pricing."""

    id: str
    title: str
    city: str
    state: str
    country: str
    property_type: str
    room_type: str
    max_guests: int
    bedrooms: int
    beds: int
    price_per_night: int
    currency: str
    rating_avg: float | None
    review_count: int
    lat: float
    lng: float
    is_superhost: bool
    photos: list[SearchPhoto]
    nights: int | None = None
    stay_total: int | None = None


class SearchPage(BaseModel):
    items: list[SearchListing]
    next_cursor: str | None
    total: int


class PriceHistogram(BaseModel):
    min: int
    max: int
    buckets: list[dict[str, int]]  # [{"from", "to", "count"}]
