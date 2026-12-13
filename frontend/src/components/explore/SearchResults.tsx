"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { List, Map as MapIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { datesLabel } from "@/components/search/labels";
import { ResultsMap } from "@/components/search/ResultsMap";
import { useSearchFilters } from "@/components/search/useSearchFilters";
import { EMPTY_FILTERS, searchApi } from "@/lib/search-api";

import { GRID, GRID_WITH_MAP } from "./grid";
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

  const grid = desktopMap ? GRID_WITH_MAP : GRID;

  let body: React.ReactNode;
  if (query.isError && !query.data) {
    body = (
      <div className="py-24 text-center">
        <h2 className="text-xl font-semibold">Search is unavailable right now</h2>
        <p className="mt-2 text-zinc-500 dark:text-zinc-400">Please try again in a moment.</p>
        <button type="button" onClick={() => query.refetch()} className="mt-6 rounded-lg border border-zinc-900 px-5 py-3 font-semibold dark:border-zinc-100">
          Retry
        </button>
      </div>
    );
  } else if (query.isSuccess && listings.length === 0) {
    body = (
      <div className="py-24 text-center">
        <h2 className="text-xl font-semibold">No exact matches</h2>
        <p className="mt-2 text-zinc-500 dark:text-zinc-400">Try changing or removing some of your filters or adjusting your search area.</p>
        <button type="button" onClick={clearAll} className="mt-6 rounded-lg border border-zinc-900 px-5 py-3 font-semibold hover:bg-zinc-50 dark:border-zinc-100 dark:hover:bg-zinc-800">
          Remove all filters
        </button>
      </div>
    );
  } else {
    body = (
      <div className={grid}>
        {listings.map((l, i) => (
          <div key={l.id} onMouseEnter={() => setHoveredId(l.id)} onMouseLeave={() => setHoveredId(null)}>
            <ListingCard
              listing={l}
              priority={i < 4}
              stayTotal={l.stay_total ?? undefined}
              nights={l.nights ?? undefined}
              dates={datesLabel(filters)}
              aspect={desktopMap ? "aspect-[20/19] min-[950px]:aspect-[4/3]" : undefined}
              rounded="rounded-[20px]"
            />
          </div>
        ))}
        {(query.isPending || isFetchingNextPage) &&
          Array.from({ length: query.isPending ? 12 : 6 }, (_, i) => <ListingCardSkeleton key={`s${i}`} />)}
      </div>
    );
  }

  return (
    <div className={desktopMap ? "md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-6 min-[1128px]:gap-12" : ""}>
      <div className="min-w-0">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-lg font-semibold md:text-[22px]">
            {total == null ? " " : total === 0 ? "" : total >= 1000 ? "Over 1,000 homes" : `${total} ${total === 1 ? "home" : "homes"}`}
            {filters.q && total ? ` in ${filters.q}` : ""}
          </h1>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-zinc-500 dark:text-zinc-400">Sort</span>
            <select
              value={filters.sort ?? ""}
              onChange={(e) => update({ sort: e.target.value || null })}
              className="rounded-full border border-zinc-300 bg-white px-4 py-2 font-medium outline-none focus:border-zinc-900 dark:focus:border-zinc-100 dark:border-zinc-600 dark:bg-zinc-900"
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
        className={`${mobileMap ? "fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] top-[140px] z-20 block" : "hidden"} ${
          desktopMap ? "md:sticky md:top-[170px] md:z-0 md:block md:h-[calc(100vh-194px)]" : "md:hidden"
        }`}
      >
        {/* Desktop: collapse the map into a full-width list (Airbnb's map-corner button) */}
        <button
          type="button"
          onClick={() => setDesktopMap(false)}
          className="absolute left-4 top-4 z-10 hidden h-10 items-center gap-2 rounded-lg bg-white px-3 text-sm font-semibold text-zinc-900 shadow-md hover:bg-zinc-50 md:flex dark:bg-zinc-900 dark:text-zinc-100 dark:shadow-black/50 dark:ring-1 dark:ring-zinc-700 dark:hover:bg-zinc-800"
        >
          <List size={16} /> <span className="hidden min-[1280px]:inline">Show list</span>
        </button>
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
        className="fixed bottom-24 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-900 px-5 py-3.5 text-sm font-semibold text-white shadow-lg hover:scale-105 md:hidden dark:bg-zinc-100 dark:text-zinc-900"
      >
        {mobileMap ? <>Show list <List size={16} /></> : <>Show map <MapIcon size={16} /></>}
      </button>
      {!desktopMap && (
        <button
          type="button"
          onClick={() => setDesktopMap(true)}
          className="fixed bottom-10 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-900 px-5 py-3.5 text-sm font-semibold text-white shadow-lg hover:scale-105 md:flex dark:bg-zinc-100 dark:text-zinc-900"
        >
          Show map <MapIcon size={16} />
        </button>
      )}
    </div>
  );
}
