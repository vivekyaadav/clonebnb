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
};

export type Review = {
  id: string;
  rating: number;
  body: string;
  created_at: string;
  author: UserPublic;
};

export type Page<T> = { items: T[]; next_cursor: string | null };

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

export const api = {
  categories: () => request<Category[]>("/property/categories"),
  listings: (params: { category?: string | null; cursor?: string | null; limit?: number }) =>
    request<Page<ListingCard>>(`/property/listings${qs(params)}`),
  listing: (id: string) => request<ListingDetail>(`/property/listings/${id}`),
  reviews: (id: string, cursor?: string | null, limit = 10) =>
    request<Page<Review>>(`/property/listings/${id}/reviews${qs({ cursor, limit })}`),
  demoUsers: () => request<UserPublic[]>("/property/auth/demo-users"),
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
};
