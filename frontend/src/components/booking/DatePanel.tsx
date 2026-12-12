"use client";

import { shortDate } from "@/lib/dates";
import { plural } from "@/lib/format";

import { StayCalendar } from "./StayCalendar";
import type { Stay } from "./useStay";

/** Calendar plus Airbnb's header ("3 nights in Goa" / "Select dates") and footer actions. */
export function DatePanel({ stay, city, months = 2, onClose }: { stay: Stay; city: string; months?: number; onClose?: () => void }) {
  const { range, nights, minNights, setRange, availability } = stay;
  const heading = nights > 0 ? `${plural(nights, "night")} in ${city}` : range?.from ? "Select checkout date" : "Select check-in date";
  const sub =
    range?.from && range.to
      ? `${shortDate(range.from, true)} – ${shortDate(range.to, true)}`
      : minNights > 1
        ? `Minimum stay: ${plural(minNights, "night")}`
        : "Add your travel dates for exact pricing";
  return (
    <div>
      <h3 className="text-[22px] font-semibold">{heading}</h3>
      <p className="mb-6 mt-1 text-sm text-zinc-500 dark:text-zinc-400">{sub}</p>
      {availability.isError ? (
        <p className="text-sm text-red-600 dark:text-red-400">Couldn&apos;t load availability. Please refresh.</p>
      ) : (
        <StayCalendar booked={availability.data?.booked ?? new Set()} minNights={minNights} range={range} onChange={setRange} months={months} />
      )}
      <div className="mt-4 flex items-center justify-end gap-4">
        <button type="button" onClick={() => setRange(undefined)} className="rounded-lg px-3 py-2 text-sm font-semibold underline hover:bg-zinc-100 dark:hover:bg-zinc-800">
          Clear dates
        </button>
        {onClose && (
          <button type="button" onClick={onClose} className="rounded-lg bg-zinc-900 px-5 py-2 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900">
            Close
          </button>
        )}
      </div>
    </div>
  );
}
