"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { FiltersModal } from "@/components/search/FiltersModal";
import { useSearchFilters } from "@/components/search/useSearchFilters";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { activeFilterCount, filtersToQuery } from "@/lib/search-api";

/**
 * Horizontal category strip + Filters button. The active category lives in the URL
 * (?category=slug); switching category keeps the other search params.
 */
export function CategoryBar() {
  const { filters, apply } = useSearchFilters();
  const active = filters.category;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const badge = activeFilterCount(filters);
  const hrefFor = (slug: string | null) => {
    const q = filtersToQuery({ ...filters, category: slug });
    return q ? `/?${q}` : "/";
  };
  const { data: categories } = useQuery({ queryKey: ["categories"], queryFn: api.categories, staleTime: Infinity });
  const scroller = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => scroller.current?.scrollBy({ left: dir * 400, behavior: "smooth" });

  return (
    <div className="flex items-center gap-6 px-6 pt-3 md:px-10 xl:px-20">
      <div className="relative min-w-0 flex-1">
        <button
          onClick={() => scroll(-1)}
          aria-label="Previous categories"
          className="absolute left-0 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-zinc-300 bg-white p-1.5 shadow-sm hover:scale-105 md:block"
        >
          <ChevronLeft size={14} />
        </button>
        <div ref={scroller} className="no-scrollbar flex gap-8 overflow-x-auto scroll-smooth md:mx-10">
          {categories?.map((c) => {
            const isActive = active === c.slug;
            return (
              <Link
                key={c.slug}
                href={hrefFor(isActive ? null : c.slug)}
                scroll={false}
                className={`flex shrink-0 flex-col items-center gap-2 border-b-2 pb-3 pt-1 text-xs font-medium transition-colors ${
                  isActive
                    ? "border-zinc-900 text-zinc-900"
                    : "border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-900"
                }`}
              >
                <Icon name={c.icon} size={24} />
                <span className="whitespace-nowrap">{c.name}</span>
              </Link>
            );
          })}
        </div>
        <button
          onClick={() => scroll(1)}
          aria-label="More categories"
          className="absolute right-0 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-zinc-300 bg-white p-1.5 shadow-sm hover:scale-105 md:block"
        >
          <ChevronRight size={14} />
        </button>
      </div>
      <button
        type="button"
        onClick={() => setFiltersOpen(true)}
        className={`relative mb-3 flex shrink-0 items-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold hover:border-zinc-900 md:px-4 ${
          badge ? "border-2 border-zinc-900 bg-zinc-50" : "border-zinc-300"
        }`}
      >
        <SlidersHorizontal size={14} /> <span className="hidden md:inline">Filters</span>
        {badge > 0 && (
          <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-zinc-900 px-1 text-[10px] text-white">
            {badge}
          </span>
        )}
      </button>
      <FiltersModal
        open={filtersOpen}
        filters={filters}
        onClose={() => setFiltersOpen(false)}
        onApply={(f) => {
          setFiltersOpen(false);
          apply(f);
        }}
      />
    </div>
  );
}
