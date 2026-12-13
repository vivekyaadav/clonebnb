"""Response models for the property API."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Photo(ORM):
    id: str
    object_key: str
    width: int
    height: int


class UserPublic(ORM):
    id: str
    name: str
    avatar_url: str | None
    is_host: bool
    is_superhost: bool


class HostDetail(UserPublic):
    host_since: date | None
    bio: str | None


class Category(ORM):
    slug: str
    name: str
    icon: str


class Amenity(ORM):
    code: str
    name: str
    category: str
    icon: str


class ListingCard(ORM):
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
    photos: list[Photo]


class RatingBreakdown(BaseModel):
    cleanliness: float
    accuracy: float
    check_in: float
    communication: float
    location: float
    value: float
    distribution: dict[int, int]  # stars -> count


class ListingDetail(ListingCard):
    description: str
    bathrooms: float
    cleaning_fee: int
    min_nights: int
    status: str
    version: int
    host: HostDetail
    host_listing_count: int
    host_review_count: int
    amenities: list[Amenity]
    categories: list[Category]
    ratings: RatingBreakdown | None


class HostListingDetail(ListingDetail):
    """Host-only view: includes the street address (public pages show the city only)."""

    address: str


class Review(ORM):
    id: str
    rating: int
    body: str
    created_at: datetime
    author: UserPublic


class Page[T](BaseModel):
    items: list[T]
    next_cursor: str | None


class DemoLoginRequest(BaseModel):
    user_id: str


class Session(BaseModel):
    user: UserPublic | None


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class OfferingCard(ORM):
    id: str
    kind: str  # experience | service
    title: str
    category: str
    city: str
    state: str
    price: int  # paise per price_unit
    price_unit: str  # guest | group | session
    duration_minutes: int
    rating_avg: float | None
    review_count: int
    photos: list[Photo]


class OfferingDetail(OfferingCard):
    description: str
    max_guests: int
    host: HostDetail


class CoHost(ORM):
    id: str
    name: str
    avatar_url: str | None
    is_superhost: bool
    host_since: date | None
    bio: str | None
    listing_count: int
    review_count: int
    rating_avg: float | None
    cities: list[str]
