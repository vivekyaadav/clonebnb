/**
 * Search service client + the URL <-> filters mapping.
 *
 * All search state lives in the URL (shareable, back-button friendly). Prices are
 * whole rupees in the URL (readable: ?min_price=2000) and paise in the API.
 */

import { ApiError, type ListingCard } from "./api";

export type SearchListing = ListingCard & { nights: number | null; stay_total: number | null };
export type SearchPage = { items: SearchListing[]; next_cursor: string | null; total: number };
export type PriceHistogram = { min: number; max: number; buckets: { from: number; to: number; count: number }[] };

export type SearchFilters = {
  q: string | null;
  check_in: string | null;
  check_out: string | null;
  adults: number;
  children: number;
  infants: number;
  pets: number;
  category: string | null;
  min_price: number | null; // rupees
  max_price: number | null; // rupees
  property_type: string[];
  room_type: string[];
  amenities: string[];
  bedrooms: number;
  beds: number;
  bathrooms: number;
  superhost: boolean;
  sort: string | null;
  bbox: string | null; // "west,south,east,north"
};

export const EMPTY_FILTERS: SearchFilters = {
  q: null,
  check_in: null,
  check_out: null,
  adults: 0,
  children: 0,
  infants: 0,
  pets: 0,
  category: null,
  min_price: null,
  max_price: null,
  property_type: [],
  room_type: [],
  amenities: [],
  bedrooms: 0,
  beds: 0,
  bathrooms: 0,
  superhost: false,
  sort: null,
  bbox: null,
};

const int = (v: string | null) => {
  const n = v == null ? NaN : Number.parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const optInt = (v: string | null) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.round(Number(v))));
const isoDate = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export function parseFilters(sp: URLSearchParams): SearchFilters {
  const check_in = isoDate(sp.get("check_in"));
  const check_out = isoDate(sp.get("check_out"));
  const bothDates = check_in && check_out && check_out > check_in;
  let adults = int(sp.get("adults"));
  // A plain ?guests=N (e.g. from a shared link) counts as adults.
  if (!adults && !sp.get("children")) adults = int(sp.get("guests"));
  return {
    q: sp.get("q")?.trim() || null,
    check_in: bothDates ? check_in : null,
    check_out: bothDates ? check_out : null,
    adults,
    children: int(sp.get("children")),
    infants: int(sp.get("infants")),
    pets: int(sp.get("pets")),
    category: sp.get("category") || null,
    min_price: optInt(sp.get("min_price")),
    max_price: optInt(sp.get("max_price")),
    property_type: sp.getAll("property_type"),
    room_type: sp.getAll("room_type"),
    amenities: sp.getAll("amenities"),
    bedrooms: int(sp.get("bedrooms")),
    beds: int(sp.get("beds")),
    bathrooms: int(sp.get("bathrooms")),
    superhost: sp.get("superhost") === "true",
    sort: sp.get("sort") || null,
    bbox: sp.get("bbox") || null,
  };
}

/** Filters -> URL query (only non-default values, stable order). */
export function filtersToQuery(f: SearchFilters): string {
  const p = new URLSearchParams();
  const set = (k: string, v: string | number | null | false) => {
    if (v !== null && v !== false && v !== 0 && v !== "") p.set(k, String(v));
  };
  set("q", f.q);
  if (f.check_in && f.check_out) {
    p.set("check_in", f.check_in);
    p.set("check_out", f.check_out);
  }
  set("adults", f.adults);
  set("children", f.children);
  set("infants", f.infants);
  set("pets", f.pets);
  set("category", f.category);
  if (f.min_price != null) p.set("min_price", String(f.min_price));
  if (f.max_price != null) p.set("max_price", String(f.max_price));
  f.property_type.forEach((v) => p.append("property_type", v));
  f.room_type.forEach((v) => p.append("room_type", v));
  f.amenities.forEach((v) => p.append("amenities", v));
  set("bedrooms", f.bedrooms);
  set("beds", f.beds);
  set("bathrooms", f.bathrooms);
  if (f.superhost) p.set("superhost", "true");
  set("sort", f.sort);
  set("bbox", f.bbox);
  return p.toString();
}

/**
 * India's bounding box. A search with nothing filled in ("Anywhere") becomes a map search
 * over the whole country, so the search button always opens the results page (list +
 * map), as Airbnb's does, instead of falling back to the home page.
 */
export const ANYWHERE_BBOX = "68.0000,6.0000,98.0000,37.0000";

export function orAnywhere(f: SearchFilters): SearchFilters {
  return isSearch(f) ? f : { ...f, bbox: ANYWHERE_BBOX };
}

export const totalGuests = (f: Pick<SearchFilters, "adults" | "children">) => f.adults + f.children;

/** Anything beyond a bare category means "use the search service" (the plain feed handles categories). */
export function isSearch(f: SearchFilters): boolean {
  return filtersToQuery({ ...f, category: null }) !== "";
}

/** Badge count on the Filters button (the modal's own filters only). */
export function activeFilterCount(f: SearchFilters): number {
  return (
    (f.min_price != null || f.max_price != null ? 1 : 0) +
    (f.room_type.length ? 1 : 0) +
    f.property_type.length +
    f.amenities.length +
    (f.bedrooms ? 1 : 0) +
    (f.beds ? 1 : 0) +
    (f.bathrooms ? 1 : 0) +
    (f.superhost ? 1 : 0)
  );
}

/** Filters -> search-service query params (prices in paise). */
function apiParams(f: SearchFilters, { withPrice = true } = {}): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.check_in && f.check_out) {
    p.set("check_in", f.check_in);
    p.set("check_out", f.check_out);
  }
  const guests = totalGuests(f);
  if (guests) p.set("guests", String(guests));
  if (f.category) p.set("category", f.category);
  if (withPrice && f.min_price != null) p.set("min_price", String(f.min_price * 100));
  if (withPrice && f.max_price != null) p.set("max_price", String(f.max_price * 100));
  f.property_type.forEach((v) => p.append("property_type", v));
  f.room_type.forEach((v) => p.append("room_type", v));
  f.amenities.forEach((v) => p.append("amenities", v));
  if (f.bedrooms) p.set("bedrooms", String(f.bedrooms));
  if (f.beds) p.set("beds", String(f.beds));
  if (f.bathrooms) p.set("bathrooms", String(f.bathrooms));
  if (f.superhost) p.set("superhost", "true");
  if (f.sort) p.set("sort", f.sort);
  if (f.bbox) p.set("bbox", f.bbox);
  return p;
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`/api/search${path}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.detail ?? res.statusText);
  }
  return res.json();
}

export const searchApi = {
  listings: (f: SearchFilters, cursor: string | null, limit = 24) => {
    const p = apiParams(f);
    p.set("limit", String(limit));
    if (cursor) p.set("cursor", cursor);
    return get<SearchPage>(`/listings?${p}`);
  },
  priceHistogram: (f: SearchFilters) => get<PriceHistogram>(`/price-histogram?${apiParams(f, { withPrice: false })}`),
};
