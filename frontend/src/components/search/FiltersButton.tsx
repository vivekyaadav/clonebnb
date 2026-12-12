"use client";

import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";

import { activeFilterCount } from "@/lib/search-api";

import { FiltersModal } from "./FiltersModal";
import { useSearchFilters } from "./useSearchFilters";

/** "Filters" button with active-count badge; opens the filters modal.
 *  `compact` = round icon-only button (mobile header, next to "Where to?"). */
export function FiltersButton({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  const { filters, apply } = useSearchFilters();
  const [open, setOpen] = useState(false);
  const badge = activeFilterCount(filters);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={badge ? `Filters, ${badge} applied` : "Filters"}
        className={`relative flex shrink-0 items-center justify-center gap-2 border text-xs font-semibold hover:border-zinc-900 dark:hover:border-zinc-100 ${
          compact ? "h-10 w-10 rounded-full" : "rounded-xl px-4 py-3"
        } ${badge ? "border-2 border-zinc-900 bg-zinc-50 dark:border-zinc-100 dark:bg-zinc-800" : "border-zinc-300 dark:border-zinc-600"} ${className}`}
      >
        <SlidersHorizontal size={compact ? 16 : 14} />
        {!compact && <span>Filters</span>}
        {badge > 0 && (
          <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-zinc-900 px-1 text-[10px] text-white dark:bg-zinc-100 dark:text-zinc-900">
            {badge}
          </span>
        )}
      </button>
      <FiltersModal
        open={open}
        filters={filters}
        onClose={() => setOpen(false)}
        onApply={(f) => {
          setOpen(false);
          apply(f);
        }}
      />
    </>
  );
}
