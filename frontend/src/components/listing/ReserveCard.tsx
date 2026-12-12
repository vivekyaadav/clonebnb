import { Star } from "lucide-react";

import type { ListingDetail } from "@/lib/api";
import { formatMoney, formatRating } from "@/lib/format";

/** Sticky price card. Date picker, guest picker, live quote and booking are wired in P2. */
export function ReserveCard({ listing }: { listing: ListingDetail }) {
  return (
    <div className="sticky top-28 rounded-xl border border-zinc-200 p-6 shadow-[0_6px_16px_rgba(0,0,0,0.12)]">
      <div className="flex items-baseline justify-between">
        <p>
          <span className="text-[22px] font-semibold">{formatMoney(listing.price_per_night)}</span> night
        </p>
        {listing.review_count > 0 && (
          <p className="flex items-center gap-1 text-sm">
            <Star size={12} className="fill-current" /> {formatRating(listing.rating_avg)} ·{" "}
            <span className="text-zinc-500 underline">{listing.review_count} reviews</span>
          </p>
        )}
      </div>
      <div className="mt-6 overflow-hidden rounded-lg border border-zinc-400">
        <div className="grid grid-cols-2">
          <div className="border-r border-zinc-400 p-3">
            <p className="text-[10px] font-bold uppercase">Check-in</p>
            <p className="text-sm text-zinc-500">Add date</p>
          </div>
          <div className="p-3">
            <p className="text-[10px] font-bold uppercase">Checkout</p>
            <p className="text-sm text-zinc-500">Add date</p>
          </div>
        </div>
        <div className="border-t border-zinc-400 p-3">
          <p className="text-[10px] font-bold uppercase">Guests</p>
          <p className="text-sm">1 guest</p>
        </div>
      </div>
      <button className="mt-4 w-full rounded-lg bg-brand py-3.5 font-semibold text-white hover:brightness-95">
        Check availability
      </button>
      <ul className="mt-4 space-y-1 text-sm text-zinc-600">
        {listing.min_nights > 1 && <li>Minimum stay: {listing.min_nights} nights</li>}
        {listing.cleaning_fee > 0 && <li>Cleaning fee: {formatMoney(listing.cleaning_fee)}</li>}
        <li>You won&apos;t be charged yet</li>
      </ul>
    </div>
  );
}
