const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** Money is stored in paise (integer minor units). */
export const formatMoney = (paise: number) => inr.format(Math.round(paise / 100));

export const formatRating = (r: number | null | undefined) => (r == null ? "New" : r.toFixed(2));

export const plural = (n: number, word: string, pluralWord = `${word}s`) =>
  `${n} ${n === 1 ? word : pluralWord}`;

export const monthYear = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

export const yearsSince = (iso: string | null) =>
  iso ? Math.max(1, new Date().getFullYear() - new Date(iso).getFullYear()) : null;

export const roomTypeLabel = (roomType: string, propertyType: string) =>
  roomType === "private_room" ? `Room in ${propertyType.toLowerCase()}` : propertyType;

/** Airbnb-style "Guest favourite": top rated with enough reviews to trust it. */
export const isGuestFavourite = (l: { rating_avg: number | null; review_count: number }) =>
  (l.rating_avg ?? 0) >= 4.85 && l.review_count >= 10;
