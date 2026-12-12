/** Typed client for P4 "social" features: wishlists, reviews (property service) and
 *  notifications (notification service). Same conventions as lib/api.ts. */
import { ApiError, type ListingCard, type Review } from "./api";

export type Wishlist = {
  id: string;
  name: string;
  count: number;
  cover_photo_key: string | null;
  listing_ids: string[];
};
export type WishlistDetail = { id: string; name: string; listings: ListingCard[] };

export type PendingReview = {
  booking_id: string;
  listing_id: string;
  listing_title: string;
  photo_key: string | null;
  city: string;
  checkout_date: string;
};

export const SUB_RATINGS = ["cleanliness", "accuracy", "check_in", "communication", "location", "value"] as const;
export type SubRating = (typeof SUB_RATINGS)[number];
export type ReviewIn = { booking_id: string; rating: number; body: string } & Record<SubRating, number>;

export type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
};
export type NotificationPage = { items: Notification[]; unread_count: number; next_cursor: string | null };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, typeof body.detail === "string" ? body.detail : res.statusText);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const social = {
  // wishlists
  wishlists: () => request<Wishlist[]>("/property/wishlists"),
  wishlist: (id: string) => request<WishlistDetail>(`/property/wishlists/${id}`),
  createWishlist: (name: string, listingId?: string) =>
    request<Wishlist>("/property/wishlists", json("POST", { name, listing_id: listingId })),
  renameWishlist: (id: string, name: string) => request<Wishlist>(`/property/wishlists/${id}`, json("PATCH", { name })),
  deleteWishlist: (id: string) => request<void>(`/property/wishlists/${id}`, json("DELETE")),
  addItem: (id: string, listingId: string) => request<void>(`/property/wishlists/${id}/items/${listingId}`, json("PUT")),
  removeItem: (id: string, listingId: string) =>
    request<void>(`/property/wishlists/${id}/items/${listingId}`, json("DELETE")),

  // reviews
  pendingReviews: () => request<PendingReview[]>("/property/reviews/pending"),
  createReview: (body: ReviewIn) => request<Review>("/property/reviews", json("POST", body)),

  // notifications
  notifications: (cursor?: string | null) =>
    request<NotificationPage>(`/notifications${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`),
  markRead: (id: string) => request<void>(`/notifications/${id}/read`, json("POST")),
  markAllRead: () => request<void>("/notifications/read-all", json("POST")),
};

/** "5m ago" style relative time for notification lists. */
export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
