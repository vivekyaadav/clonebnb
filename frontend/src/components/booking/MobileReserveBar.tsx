"use client";

import Link from "next/link";
import { useState } from "react";

import { Modal } from "@/components/ui/Modal";
import type { ListingDetail } from "@/lib/api";
import { formatStay } from "@/lib/dates";
import { formatMoney } from "@/lib/format";

import { DatePanel } from "./DatePanel";
import { GuestPicker } from "./GuestPicker";
import { PriceBreakdown } from "./PriceBreakdown";
import { checkoutHref, type Stay } from "./useStay";

/** Below lg the reserve card is replaced by a fixed bottom bar that opens the pickers in a modal. */
export function MobileReserveBar({ listing, stay }: { listing: ListingDetail; stay: Stay }) {
  const [open, setOpen] = useState(false);
  const { request, quote } = stay;
  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between border-t border-zinc-200 bg-white px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden dark:bg-zinc-900 dark:border-zinc-800">
        <div>
          <p>
            <span className="font-semibold">{formatMoney(quote.data?.total ?? listing.price_per_night)}</span>{" "}
            {quote.data ? "total" : "night"}
          </p>
          <button type="button" onClick={() => setOpen(true)} className="text-sm font-semibold underline">
            {request ? formatStay(request.check_in, request.check_out) : "Add dates"}
          </button>
        </div>
        {request && quote.data ? (
          <Link href={checkoutHref(request)} className="rounded-lg bg-brand px-8 py-3 font-semibold text-white">
            Reserve
          </Link>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg bg-brand px-6 py-3 font-semibold text-white">
            Check availability
          </button>
        )}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Your trip">
        <div className="p-6">
          <DatePanel stay={stay} city={listing.city} months={1} />
          <h3 className="mt-8 text-lg font-semibold">Guests</h3>
          <GuestPicker value={stay.guests} onChange={stay.setGuests} maxGuests={listing.max_guests} />
          {quote.isError && <p className="mt-4 text-sm text-red-600 dark:text-red-400">{(quote.error as Error).message}</p>}
          {quote.data && (
            <div className="mt-8">
              <PriceBreakdown quote={quote.data} />
            </div>
          )}
          <button type="button" onClick={() => setOpen(false)} className="mt-8 w-full rounded-lg bg-zinc-900 py-3 font-semibold text-white dark:bg-white dark:text-zinc-900">
            Done
          </button>
        </div>
      </Modal>
    </>
  );
}
