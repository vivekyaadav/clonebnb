"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { api } from "@/lib/api";
import { PROPERTY_TYPES } from "@/lib/places";
import { EMPTY_FILTERS, searchApi, type SearchFilters } from "@/lib/search-api";

import { PriceRange } from "./PriceRange";

const PLACE_TYPES = [
  { label: "Any type", value: [] as string[] },
  { label: "Room", value: ["private_room", "shared_room"] },
  { label: "Entire home", value: ["entire_place"] },
];

/** Amenity groups shown in the modal (the rest sit behind "Show more"). */
const FEATURED_GROUPS = ["Internet and office", "Kitchen and dining", "Heating and cooling", "Outdoor"];

/** Debounce a value (for the live "Show N places" count). */
function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function AnyCounter({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const btn =
    "flex h-8 w-8 items-center justify-center rounded-full border border-zinc-400 text-zinc-600 hover:border-zinc-900 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:text-zinc-200 dark:disabled:border-zinc-800 dark:disabled:text-zinc-700 dark:hover:border-zinc-100 dark:text-zinc-400 dark:border-zinc-500";
  return (
    <div className="flex items-center justify-between py-3">
      <span>{label}</span>
      <div className="flex items-center gap-4">
        <button type="button" className={btn} aria-label={`Fewer ${label}`} disabled={value === 0} onClick={() => onChange(value - 1)}>
          <Minus size={14} />
        </button>
        <span className="w-10 text-center">{value === 0 ? "Any" : value >= 8 ? "8+" : `${value}+`}</span>
        <button type="button" className={btn} aria-label={`More ${label}`} disabled={value >= 8} onClick={() => onChange(value + 1)}>
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function FiltersModal({
  open,
  filters,
  onClose,
  onApply,
}: {
  open: boolean;
  filters: SearchFilters;
  onClose: () => void;
  onApply: (f: SearchFilters) => void;
}) {
  const [draft, setDraft] = useState(filters);
  const [allAmenities, setAllAmenities] = useState(false);
  const [allTypes, setAllTypes] = useState(false);
  // Re-sync the draft from the URL each time the modal opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(filters);
  }
  const patch = (p: Partial<SearchFilters>) => setDraft((d) => ({ ...d, ...p }));

  const amenities = useQuery({ queryKey: ["amenities"], queryFn: api.amenities, staleTime: Infinity, enabled: open });
  const histKey = useMemo(() => ({ ...draft, min_price: null, max_price: null }), [draft]);
  const histFilters = useDebounced(histKey, 300);
  const histogram = useQuery({
    queryKey: ["price-histogram", histFilters],
    queryFn: () => searchApi.priceHistogram(histFilters),
    enabled: open,
    staleTime: 60_000,
  });
  const countKey = useDebounced(draft, 300);
  const count = useQuery({
    queryKey: ["search-count", countKey],
    queryFn: () => searchApi.listings(countKey, null, 1),
    enabled: open,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });

  const amenityList = amenities.data;
  const groups = useMemo(() => {
    const by = new Map<string, NonNullable<typeof amenityList>>();
    for (const a of amenityList ?? []) by.set(a.category, [...(by.get(a.category) ?? []), a]);
    const order = [...FEATURED_GROUPS, ...[...by.keys()].filter((k) => !FEATURED_GROUPS.includes(k))];
    return order.filter((k) => by.has(k)).map((k) => [k, by.get(k)!] as const);
  }, [amenityList]);
  const visibleGroups = allAmenities ? groups : groups.filter(([k]) => FEATURED_GROUPS.includes(k));
  const types = allTypes ? PROPERTY_TYPES : PROPERTY_TYPES.slice(0, 8);

  const clearAll = () =>
    setDraft({
      ...draft,
      min_price: EMPTY_FILTERS.min_price,
      max_price: EMPTY_FILTERS.max_price,
      room_type: [],
      property_type: [],
      amenities: [],
      bedrooms: 0,
      beds: 0,
      bathrooms: 0,
      superhost: false,
    });
  const total = count.data?.total;
  const section = "border-b border-zinc-200 py-8 dark:border-zinc-800";

  return (
    <Modal open={open} onClose={onClose} title="Filters" size="lg">
      <div className="px-6">
        <section className={section}>
          <h3 className="text-[22px] font-semibold">Type of place</h3>
          <div className="mt-6 grid grid-cols-3 rounded-2xl border border-zinc-300 p-1 dark:border-zinc-600">
            {PLACE_TYPES.map((t) => {
              const active = sameSet(draft.room_type, t.value);
              return (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => patch({ room_type: t.value })}
                  className={`rounded-xl py-4 font-medium ${active ? "border-2 border-zinc-900 bg-zinc-100" : "hover:bg-zinc-50"} dark:border-zinc-100`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className={section}>
          <h3 className="text-[22px] font-semibold">Price range</h3>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Nightly prices before fees and taxes</p>
          <div className="mt-6">
            <PriceRange
              histogram={histogram.data}
              min={draft.min_price}
              max={draft.max_price}
              onChange={(min_price, max_price) => patch({ min_price, max_price })}
            />
          </div>
        </section>

        <section className={section}>
          <h3 className="text-[22px] font-semibold">Rooms and beds</h3>
          <div className="mt-4">
            <AnyCounter label="Bedrooms" value={draft.bedrooms} onChange={(bedrooms) => patch({ bedrooms })} />
            <AnyCounter label="Beds" value={draft.beds} onChange={(beds) => patch({ beds })} />
            <AnyCounter label="Bathrooms" value={draft.bathrooms} onChange={(bathrooms) => patch({ bathrooms })} />
          </div>
        </section>

        <section className={section}>
          <h3 className="text-[22px] font-semibold">Property type</h3>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {types.map((t) => {
              const active = draft.property_type.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => patch({ property_type: toggle(draft.property_type, t) })}
                  className={`rounded-xl border p-4 text-left font-medium ${active ? "border-2 border-zinc-900 bg-zinc-50" : "border-zinc-300 hover:border-zinc-900"} dark:border-zinc-100`}
                >
                  {t}
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => setAllTypes((v) => !v)} className="mt-4 font-semibold underline">
            {allTypes ? "Show less" : "Show more"}
          </button>
        </section>

        <section className={section}>
          <h3 className="text-[22px] font-semibold">Amenities</h3>
          {visibleGroups.map(([group, items]) => (
            <div key={group} className="mt-6">
              <h4 className="mb-3 font-medium">{group}</h4>
              <div className="flex flex-wrap gap-3">
                {items.map((a) => {
                  const active = draft.amenities.includes(a.code);
                  return (
                    <button
                      key={a.code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => patch({ amenities: toggle(draft.amenities, a.code) })}
                      className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm ${
                        active ? "border-2 border-zinc-900 bg-zinc-50 dark:bg-zinc-800/60 dark:border-zinc-100" : "border-zinc-300 hover:border-zinc-900 dark:hover:border-zinc-100 dark:border-zinc-600"
                      }`}
                    >
                      <Icon name={a.icon} size={18} />
                      {a.name}
                      {active && <Check size={14} />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {groups.length > FEATURED_GROUPS.length && (
            <button type="button" onClick={() => setAllAmenities((v) => !v)} className="mt-6 font-semibold underline">
              {allAmenities ? "Show less" : "Show more"}
            </button>
          )}
        </section>

        <section className="py-8">
          <label className="flex cursor-pointer items-center justify-between gap-6">
            <span>
              <span className="block text-[22px] font-semibold">Superhost</span>
              <span className="mt-1 block text-sm text-zinc-500 dark:text-zinc-400">Stay with recognised hosts</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={draft.superhost}
              onChange={(e) => patch({ superhost: e.target.checked })}
              className="relative h-8 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-zinc-300 transition-colors before:absolute before:left-1 before:top-1 before:h-6 before:w-6 before:rounded-full before:bg-white before:transition-transform checked:bg-zinc-900 checked:before:translate-x-4 dark:bg-zinc-600 dark:checked:bg-zinc-100 dark:checked:before:bg-zinc-900"
            />
          </label>
        </section>
      </div>
      <div className="sticky bottom-0 flex items-center justify-between border-t border-zinc-200 bg-white px-6 py-4 dark:border-zinc-800 dark:bg-zinc-900">
        <button type="button" onClick={clearAll} className="font-semibold underline">
          Clear all
        </button>
        <button
          type="button"
          onClick={() => onApply(draft)}
          className="min-w-40 rounded-lg bg-zinc-900 px-6 py-3.5 font-semibold text-white hover:bg-black dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
        >
          {total == null ? "Show places" : total === 0 ? "No exact matches" : `Show ${total}${total >= 1000 ? "+" : ""} ${total === 1 ? "place" : "places"}`}
        </button>
      </div>
    </Modal>
  );
}
