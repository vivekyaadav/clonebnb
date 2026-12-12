"use client";

import { Counter } from "@/components/ui/Counter";

import { type Guests, totalGuests } from "./useStay";

export const guestSummary = (g: Guests) => {
  const n = totalGuests(g);
  const parts = [`${n} guest${n === 1 ? "" : "s"}`];
  if (g.infants) parts.push(`${g.infants} infant${g.infants === 1 ? "" : "s"}`);
  if (g.pets) parts.push(`${g.pets} pet${g.pets === 1 ? "" : "s"}`);
  return parts.join(", ");
};

export function GuestPicker({ value, onChange, maxGuests }: { value: Guests; onChange: (g: Guests) => void; maxGuests: number }) {
  const room = maxGuests - totalGuests(value); // seats left for adults + children
  const set = (k: keyof Guests) => (v: number) => onChange({ ...value, [k]: v });
  return (
    <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
      <Counter label="Adults" hint="Age 13+" value={value.adults} min={1} max={value.adults + room} onChange={set("adults")} />
      <Counter label="Children" hint="Ages 2–12" value={value.children} max={value.children + room} onChange={set("children")} />
      <Counter label="Infants" hint="Under 2" value={value.infants} max={5} onChange={set("infants")} />
      <Counter label="Pets" value={value.pets} max={2} onChange={set("pets")} />
      <p className="pt-4 text-xs text-zinc-500 dark:text-zinc-400">
        This place has a maximum of {maxGuests} guests, not including infants. Pets are allowed only where listed.
      </p>
    </div>
  );
}
