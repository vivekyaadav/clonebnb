# Database schema (ERD)

One SQLite file per service. Lines inside a diagram are real foreign keys. IDs that point
into another service's database (for example `bookings.listing_id`) are plain columns with no
foreign key: that data arrives by event. All IDs are UUIDv7, money is integer paise, and stay
dates are half-open `[check_in, check_out)`.

Every producing service also has `outbox(id, event_id UQ, aggregate_id, event_type, payload,
created_at, published_at)`, and every consuming service has `processed_events(event_id PK,
processed_at)`. They are left out of the diagrams.

## properties.db (property-service)

```mermaid
erDiagram
  users ||--o{ listings : hosts
  users ||--o{ reviews : writes
  users ||--o{ wishlists : owns
  listings ||--o{ listing_photos : has
  listings ||--o{ listing_amenities : has
  amenities ||--o{ listing_amenities : ""
  listings ||--o{ listing_categories : in
  categories ||--o{ listing_categories : ""
  listings ||--o{ reviews : receives
  wishlists ||--o{ wishlist_items : contains
  listings ||--o{ wishlist_items : ""
  users ||--o{ offerings : hosts
  offerings ||--o{ offering_photos : has

  users {
    string id PK
    string name
    string email UK
    string avatar_url
    bool is_host
    bool is_superhost
    date host_since
    text bio
    datetime created_at
  }
  listings {
    string id PK
    string host_id FK
    string title
    text description
    string property_type
    string room_type
    int max_guests
    int bedrooms
    int beds
    float bathrooms
    int price_per_night "paise"
    int cleaning_fee "paise"
    string currency
    int min_nights
    string address
    string city
    string state
    string country
    float lat
    float lng
    string status "draft|published|archived"
    float rating_avg
    int review_count
    int version "optimistic lock for host edits"
    datetime created_at
    datetime updated_at
    datetime deleted_at "soft delete"
  }
  listing_photos {
    string id PK
    string listing_id FK
    string object_key
    int width
    int height
    int position "UQ(listing_id, position)"
  }
  amenities {
    string id PK
    string code UK
    string name
    string category
    string icon
  }
  listing_amenities {
    string listing_id PK,FK
    string amenity_id PK,FK
  }
  categories {
    string id PK
    string slug UK
    string name
    string icon
  }
  listing_categories {
    string listing_id PK,FK
    string category_id PK,FK
  }
  reviews {
    string id PK
    string listing_id FK
    string booking_id UK "one review per stay"
    string author_id FK
    int rating "1-5"
    int cleanliness
    int accuracy
    int check_in
    int communication
    int location
    int value
    text body
    datetime created_at
  }
  review_eligibility {
    string booking_id PK "from booking.completed"
    string listing_id
    string guest_id
    date checkout_date
  }
  wishlists {
    string id PK
    string user_id FK
    string name
  }
  wishlist_items {
    string wishlist_id PK,FK
    string listing_id PK,FK
    datetime added_at
  }
  offerings {
    string id PK
    string kind "experience | service"
    string host_id FK
    string title
    string category
    text description
    string city
    string state
    int price "paise per price_unit"
    string price_unit "guest | group | session"
    int duration_minutes
    int max_guests
    float rating_avg
    int review_count
    datetime created_at
  }
  offering_photos {
    string id PK
    string offering_id FK
    string object_key
    int width
    int height
    int position "UQ(offering_id, position)"
  }
```

## bookings.db (booking-service)

```mermaid
erDiagram
  bookings ||--o{ booked_nights : reserves
  bookings ||--o{ payments : "paid by"

  listing_snapshot {
    string listing_id PK "replica from listing.* events"
    string host_id
    string host_name
    string title
    string city
    string state
    string country
    string photo_key
    int price_per_night
    int cleaning_fee
    string currency
    int max_guests
    int min_nights
    string status
    bool deleted
    int source_version "ignore older events"
  }
  listing_calendar {
    string listing_id PK
    int version "optimistic-lock row, bumped per booking/cancel"
  }
  bookings {
    string id PK
    string listing_id
    string guest_id
    string guest_name
    string host_id
    date check_in
    date check_out "CHECK > check_in"
    int guests
    string status "pending|confirmed|cancelled|completed"
    int nightly_rate "price frozen at booking"
    int nights
    int cleaning_fee
    int service_fee
    int taxes
    int total
    string currency
    string idempotency_key UK
    int version
    datetime created_at
    datetime updated_at
    datetime cancelled_at
  }
  booked_nights {
    string listing_id PK "PK(listing_id, night) = overlap guard"
    date night PK
    string booking_id FK
    string kind "booking|host_block"
  }
  payments {
    string id PK
    string booking_id FK
    string provider "mock"
    string status
    int amount
    string card_last4
    datetime created_at
  }
```

## notifications.db (notification-service)

```mermaid
erDiagram
  notifications {
    string id PK
    string user_id
    string type
    string title
    text body
    string link
    datetime read_at
    datetime created_at
  }
  recipients {
    string user_id PK "from user.upserted"
    string name
    string email
    int updated_version
  }
```

## Elasticsearch: `listings_v1` (alias `listings`)

One document per listing, built by search-ingestion. Text fields: `title`, `description`,
plus `city.text` and `state.text`. Keyword fields: city, state, country, property_type,
room_type, amenities, categories, status. Other fields: `location` (`geo_point`), price and
room counts as numbers, `rating_avg`, `review_count`, `is_superhost`, and `unavailable`
(a `date_range` array of booked stays). `photos` and the `listing_version`/`bookings`
bookkeeping are stored but not searched. See ADR 0008.
