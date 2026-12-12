"use client";

import { ChevronDown, ChevronUp, Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Popover } from "@/components/ui/Popover";
import type { ListingDetail } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { formatMoney, formatRating } from "@/lib/format";

import { DatePanel } from "./DatePanel";
import { GuestPicker, guestSummary } from "./GuestPicker";
import { PriceBreakdown } from "./PriceBreakdown";
import { checkoutHref, type Stay } from "./useStay";

/** Sticky booking card: dates + guests pickers, live quote, Reserve. */
export function ReserveCard({ listing, stay }: { listing: ListingDetail; stay: Stay }) {
  const [panel, setPanel] = useState<"dates" | "guests" | null>(null);
  const { range, request, quote } = stay;
  const close = () => setPanel(null);

  return (
    <div className="sticky top-[104px] rounded-xl border border-zinc-200 bg-white p-6 shadow-[0_6px_16px_rgba(0,0,0,0.12)] dark:bg-zinc-900 dark:shadow-[0_6px_16px_rgba(0,0,0,0.6)] dark:border-zinc-800">
      <div className="flex items-baseline justify-between">
        <p>
          <span className="text-[22px] font-semibold">
            {quote.data ? formatMoney(quote.data.subtotal / quote.data.nights) : formatMoney(listing.price_per_night)}
          </span>{" "}
          night
        </p>
        {listing.review_count > 0 && (
          <a href="#reviews" className="flex items-center gap-1 text-sm">
            <Star size={12} className="fill-current" /> {formatRating(listing.rating_avg)} ·{" "}
            <span className="text-zinc-500 underline dark:text-zinc-400">{listing.review_count} reviews</span>
          </a>
        )}
      </div>

      <div className="relative mt-6 rounded-lg border border-zinc-400 dark:border-zinc-600">
        <button type="button" onClick={() => setPanel("dates")} className="grid w-full grid-cols-2 text-left">
          <span className="border-r border-zinc-400 p-3 dark:border-zinc-600">
            <span className="block text-[10px] font-bold uppercase">Check-in</span>
            <span className={`block text-sm ${range?.from ? "" : "text-zinc-500 dark:text-zinc-400"}`}>{range?.from ? shortDate(range.from, true) : "Add date"}</span>
          </span>
          <span className="p-3">
            <span className="block text-[10px] font-bold uppercase">Checkout</span>
            <span className={`block text-sm ${range?.to ? "" : "text-zinc-500 dark:text-zinc-400"}`}>{range?.to ? shortDate(range.to, true) : "Add date"}</span>
          </span>
        </button>
        <button type="button" onClick={() => setPanel(panel === "guests" ? null : "guests")} className="flex w-full items-center justify-between border-t border-zinc-400 p-3 text-left dark:border-zinc-600">
          <span>
            <span className="block text-[10px] font-bold uppercase">Guests</span>
            <span className="block text-sm">{guestSummary(stay.guests)}</span>
          </span>
          {panel === "guests" ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        <Popover open={panel === "dates"} onClose={close} className="-right-6 -top-6 w-[680px] max-w-[calc(100vw-2rem)]">
          <DatePanel stay={stay} city={listing.city} onClose={close} />
        </Popover>
        <Popover open={panel === "guests"} onClose={close} className="left-0 right-0 top-full mt-1">
          <GuestPicker value={stay.guests} onChange={stay.setGuests} maxGuests={listing.max_guests} />
          <div className="mt-4 flex justify-end">
            <button type="button" onClick={close} className="rounded-lg px-3 py-2 font-semibold underline hover:bg-zinc-100 dark:hover:bg-zinc-800">
              Close
            </button>
          </div>
        </Popover>
      </div>

      {request ? (
        <Link
          href={checkoutHref(request)}
          aria-disabled={!quote.data}
          className={`mt-4 block w-full rounded-lg bg-brand py-3.5 text-center font-semibold text-white hover:brightness-95 ${quote.data ? "" : "pointer-events-none opacity-60"}`}
        >
          Reserve
        </Link>
      ) : (
        <button type="button" onClick={() => setPanel("dates")} className="mt-4 w-full rounded-lg bg-brand py-3.5 font-semibold text-white hover:brightness-95">
          Check availability
        </button>
      )}

      {request && <p className="mt-3 text-center text-sm text-zinc-600 dark:text-zinc-400">You won&apos;t be charged yet</p>}
      {quote.isError && <p className="mt-4 text-sm text-red-600 dark:text-red-400">{(quote.error as Error).message}</p>}
      {quote.isFetching && !quote.data && <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">Calculating price…</p>}
      {quote.data && request && (
        <div className="mt-6">
          <PriceBreakdown quote={quote.data} />
        </div>
      )}
      {!request && listing.min_nights > 1 && <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">Minimum stay: {listing.min_nights} nights</p>}
    </div>
  );
}
