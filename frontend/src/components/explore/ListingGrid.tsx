"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { api } from "@/lib/api";
import { isSearch, parseFilters } from "@/lib/search-api";

import { ListingCard, ListingCardSkeleton } from "./ListingCard";
import { SearchResults } from "./SearchResults";

const PAGE_SIZE = 24;
const GRID = "grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6";

/**
 * Explore page body. With no search params (or just a category) it is the plain
 * property feed; any search param (where/dates/guests/filters/map) switches to
 * the search service.
 */
export function ListingGrid() {
  const sp = useSearchParams();
  if (isSearch(parseFilters(new URLSearchParams(sp.toString())))) return <SearchResults />;
  return <FeedGrid category={sp.get("category")} />;
}

/** Feed grid with infinite scroll: a sentinel near the bottom fetches the next
 *  cursor page (keyset pagination on the API) when it scrolls into view. */
function FeedGrid({ category }: { category: string | null }) {
  const query = useInfiniteQuery({
    queryKey: ["listings", { category }],
    queryFn: ({ pageParam }) => api.listings({ category, cursor: pageParam, limit: PAGE_SIZE }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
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

  if (query.isError) {
    return <p className="py-20 text-center text-zinc-500">Couldn&apos;t load stays. Please refresh.</p>;
  }
  const listings = query.data?.pages.flatMap((p) => p.items) ?? [];
  if (query.isSuccess && listings.length === 0) {
    return (
      <div className="py-24 text-center">
        <h2 className="text-xl font-semibold">No exact matches</h2>
        <p className="mt-2 text-zinc-500">Try a different category.</p>
      </div>
    );
  }
  return (
    <>
      <div className={GRID}>
        {listings.map((l, i) => (
          <ListingCard key={l.id} listing={l} priority={i < 4} />
        ))}
        {(query.isPending || isFetchingNextPage) &&
          Array.from({ length: query.isPending ? 12 : 6 }, (_, i) => <ListingCardSkeleton key={`s${i}`} />)}
      </div>
      <div ref={sentinel} aria-hidden className="h-px" />
    </>
  );
}
