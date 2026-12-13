"use client";

import { Search } from "lucide-react";
import { Suspense, useState } from "react";

import { ExpandedSearch, draftFrom, type Segment } from "@/components/search/ExpandedSearch";
import { datesLabel, guestsLabel } from "@/components/search/labels";
import { useSearchFilters } from "@/components/search/useSearchFilters";
import { orAnywhere } from "@/lib/search-api";
import { HouseArt } from "@/components/ui/Illustrations";

type Labels = { where: string | null; dates: string | null; guests: string | null };

function Pill({ labels, onOpen }: { labels: Labels; onOpen?: (s: Segment) => void }) {
  // Tablet (768-950px) gets a tighter pill; desktop the full one.
  const part = "px-3 font-medium min-[950px]:px-4";
  return (
    <div className="flex items-center rounded-full border border-zinc-200 h-[52px] pl-2 pr-2 text-sm shadow-[0_1px_2px_rgba(0,0,0,0.08),0_4px_12px_rgba(0,0,0,0.05)] transition-shadow hover:shadow-[0_2px_4px_rgba(0,0,0,0.18)] dark:border-zinc-700 dark:bg-zinc-800 dark:shadow-black/40">
      <button type="button" onClick={() => onOpen?.("where")} className={`${part} flex max-w-52 items-center gap-1.5 !pl-1`}>
        <HouseArt size={34} className="shrink-0" />
        <span className="truncate">{labels.where ?? "Anywhere"}</span>
      </button>
      <span className="h-6 w-px bg-zinc-300 dark:bg-zinc-600" />
      <button type="button" onClick={() => onOpen?.("checkin")} className={part}>
        {labels.dates ?? "Anytime"}
      </button>
      <span className="h-6 w-px bg-zinc-300 dark:bg-zinc-600" />
      <button type="button" onClick={() => onOpen?.("who")} className="flex items-center pl-3 min-[950px]:pl-4">
        <span className="font-medium">{labels.guests ?? "Add guests"}</span>
        <span className="ml-3 flex h-9 w-9 items-center justify-center rounded-full bg-brand text-white">
          <Search size={14} strokeWidth={3} />
        </span>
      </button>
    </div>
  );
}

function LivePill() {
  const { filters, apply } = useSearchFilters();
  const [open, setOpen] = useState<Segment | null>(null);
  return (
    <>
      <Pill labels={{ where: filters.q, dates: datesLabel(filters), guests: guestsLabel(filters) }} onOpen={setOpen} />
      {open && (
        <ExpandedSearch
          initial={draftFrom(filters)}
          segment={open}
          onClose={() => setOpen(null)}
          onSearch={(d) => {
            setOpen(null);
            // New destination/dates: drop the old map viewport.
            apply(orAnywhere({ ...filters, ...d, q: d.q.trim() || null, bbox: null }));
          }}
        />
      )}
    </>
  );
}

/** Compact header search ("Anywhere | Any week | Add guests"); click expands the full search. */
export function SearchPill() {
  // useSearchParams needs a Suspense boundary (the header is rendered on every page).
  return (
    <Suspense fallback={<Pill labels={{ where: null, dates: null, guests: null }} />}>
      <LivePill />
    </Suspense>
  );
}
