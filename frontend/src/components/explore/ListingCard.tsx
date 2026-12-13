import { Star } from "lucide-react";
import Link from "next/link";

import { HeartButton } from "@/components/wishlists/HeartButton";
import type { ListingCard as Listing } from "@/lib/api";
import { formatMoney, formatRating, isGuestFavourite, plural, roomTypeLabel } from "@/lib/format";

import { PhotoCarousel } from "./PhotoCarousel";

/**
 * Explore / search card, in Airbnb's order: "Flat in Goa" + rating, the listing title,
 * rooms, then the price. With dates (`stayTotal`, `nights`, `dates`) it shows the stay
 * ("13–18 Dec") and "₹X for 5 nights"; otherwise the nightly price.
 * `aspect` / `rounded` let the search list use Airbnb's wider 4:3 photos next to the map.
 */
export function ListingCard({
  listing,
  priority,
  stayTotal,
  nights,
  dates,
  aspect,
  rounded = "rounded-[18px]",
}: {
  listing: Listing;
  priority?: boolean;
  stayTotal?: number;
  nights?: number;
  dates?: string | null;
  aspect?: string;
  rounded?: string;
}) {
  const l = listing;
  return (
    <Link href={`/rooms/${l.id}`} className="group block">
      <div className="relative">
        <PhotoCarousel photos={l.photos} alt={l.title} priority={priority} aspect={aspect} rounded={rounded} />
        {isGuestFavourite(l) && (
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-[13px] font-semibold text-zinc-900 shadow-sm md:text-sm">
            Guest favourite
          </span>
        )}
        <span className="absolute right-2 top-2">
          <HeartButton listingId={l.id} photoKey={l.photos[0]?.object_key} />
        </span>
      </div>
      <div className="mt-3 text-[15px] leading-5">
        <div className="flex justify-between gap-2">
          <h3 className="truncate font-medium">
            {roomTypeLabel(l.room_type, l.property_type)} in {l.city}
          </h3>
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
        {dates && <p className="text-zinc-500 dark:text-zinc-400">{dates}</p>}
        <p className="mt-1.5">
          {stayTotal != null && nights ? (
            <>
              <span className="font-semibold">{formatMoney(stayTotal)}</span> for {plural(nights, "night")}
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
      <div className="aspect-[20/19] rounded-[18px] bg-zinc-200 dark:bg-zinc-700" />
      <div className="mt-3 h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-700" />
      <div className="mt-2 h-4 w-1/2 rounded bg-zinc-200 dark:bg-zinc-700" />
      <div className="mt-2 h-4 w-1/3 rounded bg-zinc-200 dark:bg-zinc-700" />
    </div>
  );
}
