"use client";

import { Search } from "lucide-react";
import { useState } from "react";

import { ExpandedSearch, draftFrom, type Segment } from "@/components/search/ExpandedSearch";
import { useSearchFilters } from "@/components/search/useSearchFilters";
import { orAnywhere } from "@/lib/search-api";

const SEGMENTS: { id: Segment; label: string; hint: string }[] = [
  { id: "where", label: "Where", hint: "Search destinations" },
  { id: "checkin", label: "When", hint: "Add dates" },
  { id: "who", label: "Who", hint: "Add guests" },
];

/**
 * The large search bar under the desktop home header (Airbnb's resting state before
 * you scroll). Clicking a segment opens the same expanded search as the compact pill,
 * already on that segment.
 */
export function HomeSearchBar() {
  const { filters, apply } = useSearchFilters();
  const [open, setOpen] = useState<Segment | null>(null);
  return (
    <>
      <div className="relative mx-auto grid h-16 w-full max-w-[850px] grid-cols-3 items-center rounded-full border border-zinc-200 bg-white shadow-[0_3px_12px_rgba(0,0,0,0.1)] dark:border-zinc-700 dark:bg-zinc-800 dark:shadow-black/40">
        {SEGMENTS.map((s, i) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setOpen(s.id)}
            className={`relative flex h-full items-center rounded-full text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-700 ${
              i === 2 ? "pl-8 pr-16" : "px-8"
            } ${i > 0 ? "before:absolute before:left-0 before:top-1/2 before:h-8 before:w-px before:-translate-y-1/2 before:bg-zinc-200 hover:before:opacity-0 dark:before:bg-zinc-600" : ""}`}
          >
            <span className="min-w-0">
              <span className="block text-xs font-semibold">{s.label}</span>
              <span className="block truncate text-zinc-500 dark:text-zinc-400">{s.hint}</span>
            </span>
          </button>
        ))}
        {/* Like Airbnb's: searches right away (an empty search shows every home on the map). */}
        <button
          type="button"
          aria-label="Search"
          onClick={() => apply(orAnywhere({ ...filters, bbox: null }))}
          className="absolute right-2 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-brand text-white transition hover:brightness-95"
        >
          <Search size={18} strokeWidth={3} />
        </button>
      </div>
      {open && (
        <ExpandedSearch
          initial={draftFrom(filters)}
          segment={open}
          onClose={() => setOpen(null)}
          onSearch={(d) => {
            setOpen(null);
            apply(orAnywhere({ ...filters, ...d, q: d.q.trim() || null, bbox: null }));
          }}
        />
      )}
    </>
  );
}
