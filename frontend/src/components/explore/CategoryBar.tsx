"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { FiltersButton } from "@/components/search/FiltersButton";
import { useSearchFilters } from "@/components/search/useSearchFilters";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { filtersToQuery } from "@/lib/search-api";

import { GUTTER } from "./grid";

/**
 * Horizontal category strip + Filters button. The active category lives in the URL
 * (?category=slug); switching category keeps the other search params.
 */
export function CategoryBar() {
  const { filters } = useSearchFilters();
  const active = filters.category;
  const hrefFor = (slug: string | null) => {
    const q = filtersToQuery({ ...filters, category: slug });
    return q ? `/?${q}` : "/";
  };
  const { data: categories } = useQuery({ queryKey: ["categories"], queryFn: api.categories, staleTime: Infinity });
  const scroller = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => scroller.current?.scrollBy({ left: dir * 400, behavior: "smooth" });
  // Arrows + edge fades only where there is more to scroll (like Airbnb).
  const [edges, setEdges] = useState({ left: false, right: false });
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);
  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [categories, measure]);

  return (
    <div className={`${GUTTER} flex items-center gap-6 pt-3`}>
      <div className="relative min-w-0 flex-1">
        {edges.left && (
          <>
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-[5] hidden w-24 bg-gradient-to-r from-white from-40% to-transparent md:block dark:from-zinc-900" />
            <button
              onClick={() => scroll(-1)}
              aria-label="Previous categories"
              className="absolute left-0 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-zinc-300 bg-white p-1.5 shadow-sm hover:scale-105 hover:shadow-md md:block dark:border-zinc-600 dark:bg-zinc-900"
            >
              <ChevronLeft size={14} />
            </button>
          </>
        )}
        <div ref={scroller} onScroll={measure} className="no-scrollbar flex gap-8 overflow-x-auto scroll-smooth">
          {categories?.map((c) => {
            const isActive = active === c.slug;
            return (
              <Link
                key={c.slug}
                href={hrefFor(isActive ? null : c.slug)}
                scroll={false}
                className={`flex shrink-0 flex-col items-center gap-2 border-b-2 pb-3 pt-1 text-xs font-medium transition-colors ${
                  isActive
                    ? "border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
                    : "border-transparent text-zinc-500 opacity-80 hover:border-zinc-300 hover:text-zinc-900 hover:opacity-100 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-zinc-100"
                }`}
              >
                <Icon name={c.icon} size={24} />
                <span className="whitespace-nowrap">{c.name}</span>
              </Link>
            );
          })}
        </div>
        {edges.right && (
          <>
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-[5] hidden w-24 bg-gradient-to-l from-white from-40% to-transparent md:block dark:from-zinc-900" />
            <button
              onClick={() => scroll(1)}
              aria-label="More categories"
              className="absolute right-0 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-zinc-300 bg-white p-1.5 shadow-sm hover:scale-105 hover:shadow-md md:block dark:border-zinc-600 dark:bg-zinc-900"
            >
              <ChevronRight size={14} />
            </button>
          </>
        )}
      </div>
      <FiltersButton className="mb-3 hidden md:flex" />
    </div>
  );
}
