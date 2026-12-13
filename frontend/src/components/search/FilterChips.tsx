"use client";

import { FiltersButton } from "./FiltersButton";
import { useSearchFilters } from "./useSearchFilters";

/** Quick toggles shown as chips; each maps onto a filter the search service supports. */
const AMENITY_CHIPS: [code: string, label: string][] = [
  ["kitchen", "Kitchen"],
  ["wifi", "Wifi"],
  ["free_parking", "Free parking"],
  ["washer", "Washing machine"],
  ["self_checkin", "Self check-in"],
  ["ac", "Air conditioning"],
  ["pool", "Pool"],
  ["heating", "Heating"],
  ["pets", "Allows pets"],
];

const CHIP = "shrink-0 rounded-full border px-4 py-2 text-sm transition";
const OFF = "border-zinc-300 hover:border-zinc-900 dark:border-zinc-600 dark:hover:border-zinc-100";
const ON = "border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900 dark:border-zinc-100 dark:bg-zinc-800 dark:ring-zinc-100";

/**
 * Airbnb's search-results filter bar: the Filters button, a divider, then one-tap chips
 * (Superhost and common amenities). Chips scroll sideways when they don't fit.
 */
export function FilterChips() {
  const { filters, update } = useSearchFilters();
  const toggle = (code: string) =>
    update({
      amenities: filters.amenities.includes(code) ? filters.amenities.filter((a) => a !== code) : [...filters.amenities, code],
    });
  return (
    <div className="flex items-center gap-3 overflow-x-auto py-4 [scrollbar-width:none] min-[1128px]:justify-center [&::-webkit-scrollbar]:hidden">
      <FiltersButton className="!rounded-full !px-4 !py-2 !text-sm !font-normal" />
      <span className="h-8 w-px shrink-0 bg-zinc-300 dark:bg-zinc-600" />
      <button
        type="button"
        aria-pressed={filters.superhost}
        onClick={() => update({ superhost: !filters.superhost })}
        className={`${CHIP} ${filters.superhost ? ON : OFF}`}
      >
        Superhost
      </button>
      {AMENITY_CHIPS.map(([code, label]) => {
        const on = filters.amenities.includes(code);
        return (
          <button key={code} type="button" aria-pressed={on} onClick={() => toggle(code)} className={`${CHIP} ${on ? ON : OFF}`}>
            {label}
          </button>
        );
      })}
    </div>
  );
}
