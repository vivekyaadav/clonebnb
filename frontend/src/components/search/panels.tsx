"use client";

import { MapPin, Search } from "lucide-react";
import type { DateRange } from "react-day-picker";

import { StayCalendar } from "@/components/booking/StayCalendar";
import { Counter } from "@/components/ui/Counter";
import { fromISODate, toISODate } from "@/lib/dates";
import { CITY_PRESETS } from "@/lib/places";

/** What the expanded search edits before "Search" is pressed. */
export type SearchDraft = {
  q: string;
  check_in: string | null;
  check_out: string | null;
  adults: number;
  children: number;
  infants: number;
  pets: number;
};

const NO_BOOKED = new Set<string>();

/** Destination suggestions: "I'm flexible" plus matching seed cities. */
export function WherePanel({ query, onPick }: { query: string; onPick: (q: string) => void }) {
  const needle = query.trim().toLowerCase();
  const cities = CITY_PRESETS.filter(([c, s]) => !needle || c.toLowerCase().includes(needle) || s.toLowerCase().includes(needle)).slice(0, needle ? 8 : 6);
  return (
    <div>
      <p className="px-2 pb-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">{needle ? "Destinations" : "Suggested destinations"}</p>
      <ul>
        {!needle && (
          <li>
            <button type="button" onClick={() => onPick("")} className="flex w-full items-center gap-4 rounded-xl p-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800">
                <Search size={20} />
              </span>
              <span>
                <span className="block font-medium">I&apos;m flexible</span>
                <span className="block text-sm text-zinc-500 dark:text-zinc-400">Search stays anywhere in India</span>
              </span>
            </button>
          </li>
        )}
        {cities.map(([city, state]) => (
          <li key={city}>
            <button type="button" onClick={() => onPick(city)} className="flex w-full items-center gap-4 rounded-xl p-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800">
                <MapPin size={20} />
              </span>
              <span>
                <span className="block font-medium">{city}</span>
                <span className="block text-sm text-zinc-500 dark:text-zinc-400">{state}, India</span>
              </span>
            </button>
          </li>
        ))}
        {needle && cities.length === 0 && <li className="p-2 text-sm text-zinc-500 dark:text-zinc-400">Search for &ldquo;{query.trim()}&rdquo;</li>}
      </ul>
    </div>
  );
}

/** Range calendar for search (no booked nights; any stay ≥ 1 night). */
export function DatesPanel({
  draft,
  onChange,
  months = 2,
}: {
  draft: SearchDraft;
  onChange: (checkIn: string | null, checkOut: string | null) => void;
  months?: number;
}) {
  const range: DateRange | undefined = draft.check_in
    ? { from: fromISODate(draft.check_in), to: draft.check_out ? fromISODate(draft.check_out) : undefined }
    : undefined;
  return (
    <StayCalendar
      booked={NO_BOOKED}
      minNights={1}
      months={months}
      range={range}
      onChange={(r) => onChange(r?.from ? toISODate(r.from) : null, r?.to ? toISODate(r.to) : null)}
    />
  );
}

export function WhoPanel({ draft, onChange }: { draft: SearchDraft; onChange: (patch: Partial<SearchDraft>) => void }) {
  // Like Airbnb: adding children/infants/pets implies one adult.
  const withAdult = (patch: Partial<SearchDraft>) => onChange(draft.adults === 0 ? { ...patch, adults: 1 } : patch);
  const minAdults = draft.children || draft.infants || draft.pets ? 1 : 0;
  return (
    <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
      <Counter label="Adults" hint="Ages 13 or above" value={draft.adults} min={minAdults} max={16} onChange={(v) => onChange({ adults: v })} />
      <Counter label="Children" hint="Ages 2–12" value={draft.children} max={15} onChange={(v) => withAdult({ children: v })} />
      <Counter label="Infants" hint="Under 2" value={draft.infants} max={5} onChange={(v) => withAdult({ infants: v })} />
      <Counter label="Pets" hint="Bringing a service animal?" value={draft.pets} max={5} onChange={(v) => withAdult({ pets: v })} />
    </div>
  );
}
