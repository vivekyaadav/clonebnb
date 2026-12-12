"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef } from "react";

import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";

/** Horizontal category strip; the active category lives in the URL (?category=slug). */
export function CategoryBar() {
  const active = useSearchParams().get("category");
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
                href={isActive ? "/" : `/?category=${c.slug}`}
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
      <button className="mb-3 hidden shrink-0 items-center gap-2 rounded-xl border border-zinc-300 px-4 py-3 text-xs font-semibold hover:border-zinc-900 md:flex">
        <SlidersHorizontal size={14} /> Filters
      </button>
    </div>
  );
}
