"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { List, Map as MapIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { ResultsMap } from "@/components/search/ResultsMap";
import { useSearchFilters } from "@/components/search/useSearchFilters";
import { EMPTY_FILTERS, searchApi } from "@/lib/search-api";

import { ListingCard, ListingCardSkeleton } from "./ListingCard";

const PAGE_SIZE = 24;
const SORTS = [
  { value: "", label: "Recommended" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "rating", label: "Top rated" },
];

/**
 * Search results from the search service (Elasticsearch): infinite scroll over
 * search_after cursors, plus a price-pin map (split view on desktop, full screen
 * on mobile). The URL is the single source of truth for the query.
 */
export function SearchResults() {
  const { filters, update, apply } = useSearchFilters();
  const [desktopMap, setDesktopMap] = useState(true);
  const [mobileMap, setMobileMap] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const query = useInfiniteQuery({
    queryKey: ["search", filters],
    queryFn: ({ pageParam }) => searchApi.listings(filters, pageParam, PAGE_SIZE),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    placeholderData: (prev) => prev, // keep pins/cards while a map move refetches
  });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;

  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && !isFetchingNextPage && fetchNextPage(),
      { rootMargin: "800px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const listings = query.data?.pages.flatMap((p) => p.items) ?? [];
  const total = query.data?.pages[0]?.total;
  const clearAll = () => apply({ ...EMPTY_FILTERS });

  const grid = desktopMap
    ? "grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3"
    : "grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6";

  let body: React.ReactNode;
  if (query.isError && !query.data) {
    body = (
      <div className="py-24 text-center">
        <h2 className="text-xl font-semibold">Search is unavailable right now</h2>
        <p className="mt-2 text-zinc-500">Please try again in a moment.</p>
        <button type="button" onClick={() => query.refetch()} className="mt-6 rounded-lg border border-zinc-900 px-5 py-3 font-semibold">
          Retry
        </button>
      </div>
    );
  } else if (query.isSuccess && listings.length === 0) {
    body = (
      <div className="py-24 text-center">
        <h2 className="text-xl font-semibold">No exact matches</h2>
        <p className="mt-2 text-zinc-500">Try changing or removing some of your filters or adjusting your search area.</p>
        <button type="button" onClick={clearAll} className="mt-6 rounded-lg border border-zinc-900 px-5 py-3 font-semibold hover:bg-zinc-50">
          Remove all filters
        </button>
      </div>
    );
  } else {
    body = (
      <div className={grid}>
        {listings.map((l, i) => (
          <div key={l.id} onMouseEnter={() => setHoveredId(l.id)} onMouseLeave={() => setHoveredId(null)}>
            <ListingCard listing={l} priority={i < 4} stayTotal={l.stay_total ?? undefined} nights={l.nights ?? undefined} />
          </div>
        ))}
        {(query.isPending || isFetchingNextPage) &&
          Array.from({ length: query.isPending ? 12 : 6 }, (_, i) => <ListingCardSkeleton key={`s${i}`} />)}
      </div>
    );
  }

  return (
    <div className={desktopMap ? "md:grid md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-6" : ""}>
      <div className="min-w-0">
        <div className="mb-6 flex items-center justify-between gap-4">
          <p className="font-medium">
            {total == null ? " " : total === 0 ? "" : total >= 1000 ? "Over 1,000 places" : `${total} ${total === 1 ? "place" : "places"}`}
            {filters.q && total ? ` in ${filters.q}` : ""}
          </p>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-zinc-500">Sort</span>
            <select
              value={filters.sort ?? ""}
              onChange={(e) => update({ sort: e.target.value || null })}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 font-medium outline-none focus:border-zinc-900"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {body}
        <div ref={sentinel} aria-hidden className="h-px" />
      </div>

      <div
        className={`${mobileMap ? "fixed inset-x-0 bottom-0 top-[150px] z-20 block" : "hidden"} ${
          desktopMap ? "md:sticky md:top-[180px] md:z-0 md:block md:h-[calc(100vh-200px)]" : "md:hidden"
        }`}
      >
        <ResultsMap
          listings={listings}
          hoveredId={hoveredId}
          bboxActive={!!filters.bbox}
          onMove={(bbox) => update({ bbox }, { replace: true })}
        />
      </div>

      {/* Airbnb's floating "Show map / Show list" pill */}
      <button
        type="button"
        onClick={() => setMobileMap((v) => !v)}
        className="fixed bottom-24 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-900 px-5 py-3.5 text-sm font-semibold text-white shadow-lg hover:scale-105 md:hidden"
      >
        {mobileMap ? <>Show list <List size={16} /></> : <>Show map <MapIcon size={16} /></>}
      </button>
      <button
        type="button"
        onClick={() => setDesktopMap((v) => !v)}
        className="fixed bottom-10 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-900 px-5 py-3.5 text-sm font-semibold text-white shadow-lg hover:scale-105 md:flex"
      >
        {desktopMap ? <>Show list <List size={16} /></> : <>Show map <MapIcon size={16} /></>}
      </button>
    </div>
  );
}
