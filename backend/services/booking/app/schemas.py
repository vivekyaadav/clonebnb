from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator


class StayIn(BaseModel):
    listing_id: str
    check_in: date
    check_out: date
    guests: int = Field(ge=1, le=50)


class BookingIn(StayIn):
    idempotency_key: str = Field(min_length=8, max_length=100)
    card_number: str

    @field_validator("card_number")
    @classmethod
    def digits_only(cls, v: str) -> str:
        v = v.replace(" ", "").replace("-", "")
        if not v.isdigit() or not 12 <= len(v) <= 19:
            raise ValueError("Enter a valid card number")
        return v


class Quote(BaseModel):
    listing_id: str
    check_in: date
    check_out: date
    guests: int
    nights: int
    nightly_rate: int
    subtotal: int
    cleaning_fee: int
    service_fee: int
    taxes: int
    total: int
    currency: str


class ListingSummary(BaseModel):
    title: str
    city: str
    state: str
    country: str
    photo_key: str | None


class BookingOut(BaseModel):
    id: str
    listing_id: str
    guest_id: str
    guest_name: str
    host_id: str
    check_in: date
    check_out: date
    guests: int
    status: str
    nightly_rate: int
    nights: int
    cleaning_fee: int
    service_fee: int
    taxes: int
    total: int
    currency: str
    created_at: datetime
    cancelled_at: datetime | None
    listing: ListingSummary | None


class Trips(BaseModel):
    upcoming: list[BookingOut]
    past: list[BookingOut]
    cancelled: list[BookingOut]


class Availability(BaseModel):
    listing_id: str
    unavailable: list[date]
    min_nights: int
    max_guests: int
    price_per_night: int
    cleaning_fee: int
    currency: str
