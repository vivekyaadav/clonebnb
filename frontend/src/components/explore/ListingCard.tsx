import { Star } from "lucide-react";
import Link from "next/link";

import { HeartButton } from "@/components/wishlists/HeartButton";
import type { ListingCard as Listing } from "@/lib/api";
import { formatMoney, formatRating, isGuestFavourite, plural } from "@/lib/format";

import { PhotoCarousel } from "./PhotoCarousel";
import { placeLabel } from "./placeLabel";

/** `stayTotal`/`nights` (search with dates) switch the price line to "₹X total · ₹Y night". */
export function ListingCard({
  listing,
  priority,
  stayTotal,
  nights,
}: {
  listing: Listing;
  priority?: boolean;
  stayTotal?: number;
  nights?: number;
}) {
  const l = listing;
  return (
    <Link href={`/rooms/${l.id}`} className="group block">
      <div className="relative">
        <PhotoCarousel photos={l.photos} alt={l.title} priority={priority} />
        {isGuestFavourite(l) && (
          <span className="absolute left-3 top-3 rounded-full bg-white px-3 py-1 text-[13px] font-semibold text-zinc-900 shadow-sm">
            Guest favourite
          </span>
        )}
        <span className="absolute right-2 top-2">
          <HeartButton listingId={l.id} photoKey={l.photos[0]?.object_key} />
        </span>
      </div>
      <div className="mt-3 text-[15px] leading-5">
        <div className="flex justify-between gap-2">
          <h3 className="truncate font-semibold">{placeLabel(l)}</h3>
          <span className="flex shrink-0 items-center gap-1">
            <Star size={12} className="fill-current" />
            {formatRating(l.rating_avg)}
            {l.review_count > 0 && <span className="text-zinc-500 dark:text-zinc-400">({l.review_count})</span>}
          </span>
        </div>
        <p className="truncate text-zinc-500 dark:text-zinc-400">{l.title}</p>
        <p className="text-zinc-500 dark:text-zinc-400">
          {plural(l.bedrooms, "bedroom")} · {plural(l.beds, "bed")}
        </p>
        <p className="mt-1.5">
          {stayTotal != null && nights ? (
            <>
              <span className="font-semibold underline">{formatMoney(stayTotal)}</span> total
              <span className="text-zinc-500 dark:text-zinc-400"> · {formatMoney(l.price_per_night)} night</span>
            </>
          ) : (
            <>
              <span className="font-semibold">{formatMoney(l.price_per_night)}</span> night
            </>
          )}
        </p>
      </div>
    </Link>
  );
}

export function ListingCardSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-[20/19] rounded-xl bg-zinc-200 dark:bg-zinc-700" />
      <div className="mt-3 h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-700" />
      <div className="mt-2 h-4 w-1/2 rounded bg-zinc-200 dark:bg-zinc-700" />
      <div className="mt-2 h-4 w-1/3 rounded bg-zinc-200 dark:bg-zinc-700" />
    </div>
  );
}
