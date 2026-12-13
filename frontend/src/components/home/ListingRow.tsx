"use client";

import { ArrowRight, ChevronLeft, ChevronRight, Star } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { PhotoCarousel } from "@/components/explore/PhotoCarousel";
import { HeartButton } from "@/components/wishlists/HeartButton";
import type { ListingCard } from "@/lib/api";
import { formatMoney, isGuestFavourite, roomTypeLabel } from "@/lib/format";

/**
 * Cards per visible row, like Airbnb's home page: ~2.3 on phones (the cut-off card
 * hints that the row scrolls), then 3 / 5 / 6 / 7 / 8 as the screen widens.
 */
const TRACK =
  "grid auto-cols-[42%] grid-flow-col gap-3 min-[550px]:auto-cols-[30%] min-[950px]:auto-cols-[calc((100%-4*12px)/5)] min-[1128px]:auto-cols-[calc((100%-5*12px)/6)] min-[1440px]:auto-cols-[calc((100%-6*12px)/7)] min-[1880px]:auto-cols-[calc((100%-7*12px)/8)]";

/** One "Popular homes in …  →" row: title links to the full search, arrows page the row. */
export function ListingRow({
  listings,
  priority,
  ...row
}: {
  title: string;
  subtitle?: string;
  href: string;
  listings: ListingCard[];
  priority?: boolean;
}) {
  return (
    <CardRow {...row}>
      {listings.map((l, i) => (
        <RowCard key={l.id} listing={l} priority={priority && i < 4} />
      ))}
    </CardRow>
  );
}

/** The row shell shared by homes, experiences and services: linked title, arrows, scrolling track. */
export function CardRow({
  title,
  subtitle,
  href,
  children,
}: {
  title: string;
  subtitle?: string;
  href: string;
  children: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }, []);
  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);
  const page = (dir: number) => track.current?.scrollBy({ left: dir * track.current.clientWidth, behavior: "smooth" });

  const arrow = "flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-zinc-200 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 dark:disabled:hover:bg-zinc-800";
  return (
    <section className="py-4 md:py-5">
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <Link href={href} className="group flex items-center gap-2 text-lg font-semibold tracking-tight md:text-[22px]">
            <span className="truncate">{title}</span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 transition group-hover:bg-zinc-200 md:h-8 md:w-8 dark:bg-zinc-800 dark:group-hover:bg-zinc-700">
              <ArrowRight size={16} strokeWidth={2.5} />
            </span>
          </Link>
          {subtitle && <p className="mt-0.5 text-sm text-zinc-500 md:text-base dark:text-zinc-400">{subtitle}</p>}
        </div>
        <div className="hidden gap-2 md:flex">
          <button type="button" aria-label={`Previous ${title}`} disabled={edges.start} onClick={() => page(-1)} className={arrow}>
            <ChevronLeft size={16} strokeWidth={2.5} />
          </button>
          <button type="button" aria-label={`Next ${title}`} disabled={edges.end} onClick={() => page(1)} className={arrow}>
            <ChevronRight size={16} strokeWidth={2.5} />
          </button>
        </div>
      </div>
      {/* On phones the row bleeds to the screen edges, as in the Airbnb app. */}
      <div
        ref={track}
        onScroll={measure}
        className={`${TRACK} -mx-6 snap-x snap-mandatory scroll-px-6 overflow-x-auto px-6 [scrollbar-width:none] md:mx-0 md:scroll-px-0 md:px-0 [&::-webkit-scrollbar]:hidden`}
      >
        {children}
      </div>
    </section>
  );
}

/** Airbnb's short rating: 5.0, 4.9, 4.92. */
export function formatRating(r: number) {
  return r >= 4.995 ? "5.0" : r.toFixed(2).replace(/0$/, "");
}

function RowCard({ listing: l, priority }: { listing: ListingCard; priority?: boolean }) {
  return (
    <Link href={`/rooms/${l.id}`} className="group block snap-start">
      <div className="relative">
        <PhotoCarousel
          photos={l.photos}
          alt={l.title}
          priority={priority}
          aspect="aspect-[20/19]"
          rounded="rounded-[18px]"
          dotsOnHover
          sizes="(max-width: 550px) 45vw, (max-width: 950px) 30vw, (max-width: 1440px) 18vw, 14vw"
        />
        {isGuestFavourite(l) && (
          <span className="pointer-events-none absolute left-2 top-2 max-w-[calc(100%-3.5rem)] truncate rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold md:left-2.5 md:top-2.5 md:px-2.5 md:py-1 md:text-xs text-zinc-900 shadow-sm">
            Guest favourite
          </span>
        )}
        <span className="absolute right-1.5 top-1.5">
          <HeartButton listingId={l.id} photoKey={l.photos[0]?.object_key} />
        </span>
      </div>
      <div className="mt-2.5 text-[13px] leading-[18px] md:text-[15px] md:leading-5">
        <h3 className="truncate font-medium">
          {roomTypeLabel(l.room_type, l.property_type)} in {l.city}
        </h3>
        <p className="truncate text-[13px] text-zinc-500 md:text-sm dark:text-zinc-400">
          {formatMoney(l.price_per_night)} night
          {l.rating_avg != null && (
            <>
              {" · "}
              <Star size={10} className="-mt-0.5 inline fill-current" /> {formatRating(l.rating_avg)}
            </>
          )}
        </p>
      </div>
    </Link>
  );
}
