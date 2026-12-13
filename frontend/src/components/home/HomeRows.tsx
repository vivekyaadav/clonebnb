"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { api, type ListingCard } from "@/lib/api";
import { isGuestFavourite } from "@/lib/format";

import { ListingRow } from "./ListingRow";

const MIN_ROW = 4;
const TITLES = ["Popular homes in", "Stay in", "Homes in", "Getaways in"];

/** All published listings (a few pages of the property feed; the demo has ~60). */
export async function allListings(): Promise<ListingCard[]> {
  const items: ListingCard[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 10; i++) {
    const page = await api.listings({ cursor, limit: 50 });
    items.push(...page.items);
    cursor = page.next_cursor;
    if (!cursor) break;
  }
  return items;
}

type Row = { title: string; subtitle?: string; href: string; listings: ListingCard[] };

/**
 * Airbnb's home page groups stays into rows by destination. With this demo's data
 * (a few listings per city) a row is a state: the biggest states get their own row,
 * a "Guest favourites" row sits second, and everything else ends up in a final row.
 * Each row title opens the full search for that destination.
 */
export function buildRows(listings: ListingCard[]): Row[] {
  const byState = new Map<string, ListingCard[]>();
  for (const l of listings) byState.set(l.state, [...(byState.get(l.state) ?? []), l]);
  const big = [...byState.entries()].filter(([, ls]) => ls.length >= MIN_ROW).sort((a, b) => b[1].length - a[1].length);

  const rows: Row[] = big.map(([state, ls], i) => ({
    title: `${TITLES[i % TITLES.length]} ${state}`,
    href: `/?q=${encodeURIComponent(state)}`,
    listings: [...ls].sort((a, b) => b.review_count - a.review_count),
  }));
  const favourites = listings.filter(isGuestFavourite).sort((a, b) => (b.rating_avg ?? 0) - (a.rating_avg ?? 0));
  if (favourites.length >= MIN_ROW) rows.splice(1, 0, {
      title: "Guest favourite homes",
      subtitle: "Guests often rate these homes highly",
      href: "/?sort=rating",
      listings: favourites,
    });
  const rest = listings.filter((l) => (byState.get(l.state)?.length ?? 0) < MIN_ROW);
  if (rest.length) rows.push({ title: "More stays across India", subtitle: "Smaller destinations worth a visit", href: "/?all=1", listings: rest });
  return rows;
}

export function HomeRows() {
  const query = useQuery({ queryKey: ["listings", "all"], queryFn: allListings, staleTime: 60_000 });
  if (query.isError) {
    return <p className="py-20 text-center text-zinc-500 dark:text-zinc-400">Couldn&apos;t load stays. Please refresh.</p>;
  }
  if (!query.data) return <HomeRowsSkeleton />;
  return (
    <>
      {buildRows(query.data).map((row, i) => (
        <ListingRow key={row.title} {...row} priority={i === 0} />
      ))}
      <div className="flex justify-center py-8">
        <Link
          href="/?all=1"
          className="rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
        >
          Show all homes
        </Link>
      </div>
    </>
  );
}

export function HomeRowsSkeleton() {
  return (
    <div className="animate-pulse">
      {Array.from({ length: 3 }, (_, r) => (
        <div key={r} className="py-5">
          <div className="mb-4 h-6 w-64 rounded bg-zinc-200 dark:bg-zinc-700" />
          <div className="grid auto-cols-[42%] grid-flow-col gap-3 overflow-hidden min-[550px]:auto-cols-[30%] min-[950px]:auto-cols-[calc((100%-4*16px)/5)] min-[950px]:gap-4 min-[1128px]:auto-cols-[calc((100%-5*16px)/6)] min-[1440px]:auto-cols-[calc((100%-6*16px)/7)]">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i}>
                <div className="aspect-square rounded-2xl bg-zinc-200 dark:bg-zinc-700" />
                <div className="mt-2 h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-700" />
                <div className="mt-1.5 h-4 w-1/2 rounded bg-zinc-200 dark:bg-zinc-700" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
