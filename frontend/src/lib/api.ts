/** Typed client for the gateway's /api routes (same origin, auth via HttpOnly cookie). */

export type Photo = { id: string; object_key: string; width: number; height: number };

export type UserPublic = {
  id: string;
  name: string;
  avatar_url: string | null;
  is_host: boolean;
  is_superhost: boolean;
};

export type Host = UserPublic & { host_since: string | null; bio: string | null };
export type Category = { slug: string; name: string; icon: string };
export type Amenity = { code: string; name: string; category: string; icon: string };

export type ListingCard = {
  id: string;
  title: string;
  city: string;
  state: string;
  country: string;
  property_type: string;
  room_type: string;
  max_guests: number;
  bedrooms: number;
  beds: number;
  price_per_night: number; // paise
  currency: string;
  rating_avg: number | null;
  review_count: number;
  lat: number;
  lng: number;
  is_superhost: boolean;
  photos: Photo[];
};

export type RatingBreakdown = {
  cleanliness: number;
  accuracy: number;
  check_in: number;
  communication: number;
  location: number;
  value: number;
  distribution: Record<string, number>;
};

export type ListingDetail = ListingCard & {
  description: string;
  bathrooms: number;
  cleaning_fee: number;
  min_nights: number;
  status: string;
  version: number;
  host: Host;
  host_listing_count: number;
  host_review_count: number;
  amenities: Amenity[];
  categories: Category[];
  ratings: RatingBreakdown | null;
  address?: string; // returned by the host endpoints (edit form)
};

export type Review = {
  id: string;
  rating: number;
  body: string;
  created_at: string;
  author: UserPublic;
};

/** An experience or a service (read-only catalogue; prices in paise per price_unit). */
export type OfferingKind = "experience" | "service";
export type Offering = {
  id: string;
  kind: OfferingKind;
  title: string;
  category: string;
  city: string;
  state: string;
  price: number;
  price_unit: "guest" | "group" | "session";
  duration_minutes: number;
  rating_avg: number | null;
  review_count: number;
  photos: Photo[];
};
export type OfferingDetail = Offering & { description: string; max_guests: number; host: Host };

/** An experienced host listed in the "Find a co-host" directory. */
export type CoHost = {
  id: string;
  name: string;
  avatar_url: string | null;
  is_superhost: boolean;
  host_since: string | null;
  bio: string | null;
  listing_count: number;
  review_count: number;
  rating_avg: number | null;
  cities: string[];
};

export type Page<T> = { items: T[]; next_cursor: string | null };

// ---------------------------------------------------------------- booking service

export type Availability = {
  listing_id: string;
  unavailable: string[]; // booked/blocked nights, YYYY-MM-DD
  min_nights: number;
  max_guests: number;
  price_per_night: number;
  cleaning_fee: number;
  currency: string;
};

export type StayRequest = { listing_id: string; check_in: string; check_out: string; guests: number };

export type Quote = StayRequest & {
  nights: number;
  nightly_rate: number;
  subtotal: number;
  cleaning_fee: number;
  service_fee: number;
  taxes: number;
  total: number;
  currency: string;
};

export type BookingStatus = "pending" | "confirmed" | "cancelled" | "completed";

export type Booking = {
  id: string;
  listing_id: string;
  guest_id: string;
  guest_name: string;
  host_id: string;
  check_in: string;
  check_out: string;
  guests: number;
  status: BookingStatus;
  nightly_rate: number;
  nights: number;
  cleaning_fee: number;
  service_fee: number;
  taxes: number;
  total: number;
  currency: string;
  created_at: string;
  cancelled_at: string | null;
  listing: { title: string; city: string; state: string; country: string; photo_key: string | null };
};

export type Trips = { upcoming: Booking[]; past: Booking[]; cancelled: Booking[] };

// ---------------------------------------------------------------- host listing management

export type ListingStatus = "draft" | "published" | "archived";

export type PhotoIn = { object_key: string; width: number; height: number };

export type ListingIn = {
  title: string;
  description: string;
  property_type: string;
  room_type: "entire_place" | "private_room" | "shared_room";
  max_guests: number;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  price_per_night: number; // paise
  cleaning_fee: number; // paise
  min_nights: number;
  address: string;
  city: string;
  state: string;
  country: string;
  lat: number;
  lng: number;
  amenities: string[];
  categories: string[];
  photos: PhotoIn[];
  status: "draft" | "published";
};

export type Presign = { object_key: string; upload_url: string; headers: Record<string, string> };

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.detail ?? res.statusText);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

function qs(params: Record<string, string | number | null | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export const api = {
  amenities: () => request<Amenity[]>("/property/amenities"),
  categories: () => request<Category[]>("/property/categories"),
  listings: (params: { category?: string | null; cursor?: string | null; limit?: number }) =>
    request<Page<ListingCard>>(`/property/listings${qs(params)}`),
  listing: (id: string) => request<ListingDetail>(`/property/listings/${id}`),
  offerings: (kind: OfferingKind) => request<Offering[]>(`/property/offerings${qs({ kind })}`),
  offering: (id: string) => request<OfferingDetail>(`/property/offerings/${id}`),
  cohosts: (city?: string | null) => request<CoHost[]>(`/property/cohosts${qs({ city })}`),
  reviews: (id: string, cursor?: string | null, limit = 10) =>
    request<Page<Review>>(`/property/listings/${id}/reviews${qs({ cursor, limit })}`),
  demoUsers: () => request<UserPublic[]>("/property/auth/demo-users"),
  authProviders: () => request<{ google: boolean; demo: boolean }>("/property/auth/providers"),
  demoLogin: (userId: string) =>
    request<{ user: UserPublic }>("/property/auth/demo-login", {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    }),
  logout: () => request<void>("/property/auth/logout", { method: "POST" }),
  me: async (): Promise<UserPublic | null> => {
    try {
      return (await request<{ user: UserPublic | null }>("/property/auth/session")).user;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null; // expired/invalid cookie
      throw e;
    }
  },

  // booking service
  availability: (listingId: string, start: string, end: string) =>
    request<Availability>(`/booking/listings/${listingId}/availability${qs({ start, end })}`),
  quote: (body: StayRequest) => request<Quote>("/booking/quotes", post(body)),
  createBooking: (body: StayRequest & { idempotency_key: string; card_number: string }) =>
    request<Booking>("/booking/bookings", post(body)),
  booking: (id: string) => request<Booking>(`/booking/bookings/${id}`),
  cancelBooking: (id: string) => request<Booking>(`/booking/bookings/${id}/cancel`, { method: "POST" }),
  trips: () => request<Trips>("/booking/trips"),
  hostBookings: (listingId?: string) => request<Booking[]>(`/booking/host/bookings${qs({ listing_id: listingId })}`),

  // host listing management (property service)
  hostListings: () => request<ListingDetail[]>("/property/host/listings"),
  hostListing: (id: string) => request<ListingDetail>(`/property/host/listings/${id}`),
  createListing: (body: ListingIn) => request<ListingDetail>("/property/host/listings", post(body)),
  updateListing: (id: string, body: ListingIn & { version: number }) =>
    request<ListingDetail>(`/property/host/listings/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteListing: (id: string) => request<void>(`/property/host/listings/${id}`, { method: "DELETE" }),
  presign: (contentType: string) => request<Presign>("/property/uploads/presign", post({ content_type: contentType })),
};

/** PUT a file straight to object storage via a presigned URL, reporting upload progress (0-1).
 *  XHR rather than fetch because fetch has no upload progress events. */
export function uploadToPresignedUrl(
  presign: Presign,
  file: Blob,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", presign.upload_url);
    for (const [k, v] of Object.entries(presign.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError(xhr.status, "Upload failed")));
    xhr.onerror = () => reject(new ApiError(0, "Upload failed (network)"));
    xhr.send(file);
  });
}
