"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Brush,
  Camera,
  ChefHat,
  Dumbbell,
  Flower2,
  HandHeart,
  Landmark,
  LayoutGrid,
  type LucideIcon,
  Mountain,
  Palette,
  Star,
  UtensilsCrossed,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { PhotoCarousel } from "@/components/explore/PhotoCarousel";
import { CardRow, formatRating } from "@/components/home/ListingRow";
import { api, type Offering, type OfferingKind } from "@/lib/api";
import { formatMoney } from "@/lib/format";

const ICONS: Record<string, LucideIcon> = {
  "Food & drink": UtensilsCrossed,
  "History & culture": Landmark,
  "Nature & outdoors": Mountain,
  Wellness: Flower2,
  "Art & craft": Palette,
  "Private chef": ChefHat,
  Photography: Camera,
  Massage: HandHeart,
  "Hair & makeup": Brush,
  "Personal training": Dumbbell,
};

const COPY: Record<OfferingKind, { path: string; noun: string; heading: (c: string) => string; sub: string }> = {
  experience: {
    path: "/experiences",
    noun: "experiences",
    heading: (c) => `${c} experiences`,
    sub: "Hosted by locals who know the place best",
  },
  service: {
    path: "/services",
    noun: "services",
    heading: (c) => c,
    sub: "Brought to your stay by local professionals",
  },
};

/** "/ guest", "/ group", "/ session" after the price, as on Airbnb's cards. */
export const unitLabel = (u: Offering["price_unit"]) => `/ ${u}`;

/**
 * The Experiences / Services tab. A category bar that starts with "All" (like Airbnb's)
 * filters the page through `?category=`: "All" shows one scrolling row per category,
 * a single category shows all of its offerings in a grid.
 */
export function OfferingsPage({ kind }: { kind: OfferingKind }) {
  const copy = COPY[kind];
  const selected = useSearchParams().get("category");
  const query = useQuery({ queryKey: ["offerings", kind], queryFn: () => api.offerings(kind), staleTime: 60_000 });

  if (query.isError) {
    return <p className="py-20 text-center text-zinc-500 dark:text-zinc-400">Couldn&apos;t load {copy.noun}. Please refresh.</p>;
  }
  if (!query.data) return <OfferingsSkeleton />;

  const byCategory = new Map<string, Offering[]>();
  for (const o of query.data) byCategory.set(o.category, [...(byCategory.get(o.category) ?? []), o]);
  // Curated order (the order of ICONS); anything unknown goes last.
  const order = (c: string) => (Object.keys(ICONS).indexOf(c) + 1 || 99);
  const categories = [...byCategory.keys()].sort((a, b) => order(a) - order(b));
  const active = selected && byCategory.has(selected) ? selected : null;

  return (
    <>
      <nav aria-label={`${copy.noun} categories`} className="-mx-6 mb-2 flex gap-2 overflow-x-auto px-6 pb-2 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
        <CategoryChip href={copy.path} label="All" Icon={LayoutGrid} active={!active} />
        {categories.map((c) => (
          <CategoryChip
            key={c}
            href={`${copy.path}?category=${encodeURIComponent(c)}`}
            label={c}
            Icon={ICONS[c] ?? LayoutGrid}
            active={active === c}
          />
        ))}
      </nav>

      {active ? (
        <section className="py-4">
          <h1 className="text-[22px] font-semibold tracking-tight">{copy.heading(active)}</h1>
          <p className="mt-0.5 text-zinc-500 dark:text-zinc-400">
            {byCategory.get(active)!.length} {copy.noun} · {copy.sub}
          </p>
          <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 min-[744px]:grid-cols-3 min-[950px]:grid-cols-4 min-[1128px]:grid-cols-5 min-[1440px]:grid-cols-6">
            {byCategory.get(active)!.map((o, i) => (
              <OfferingCardView key={o.id} offering={o} priority={i < 6} />
            ))}
          </div>
        </section>
      ) : (
        categories.map((c, r) => (
          <CardRow key={c} title={copy.heading(c)} subtitle={r === 0 ? copy.sub : undefined} href={`${copy.path}?category=${encodeURIComponent(c)}`}>
            {byCategory.get(c)!.map((o, i) => (
              <OfferingCardView key={o.id} offering={o} priority={r === 0 && i < 4} snap />
            ))}
          </CardRow>
        ))
      )}
    </>
  );
}

function CategoryChip({ href, label, Icon, active }: { href: string; label: string; Icon: LucideIcon; active: boolean }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "page" : undefined}
      className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition ${
        active
          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
          : "border-zinc-300 hover:border-zinc-900 dark:border-zinc-600 dark:hover:border-zinc-300"
      }`}
    >
      <Icon size={16} strokeWidth={2} />
      {label}
    </Link>
  );
}

export function OfferingCardView({ offering: o, priority, snap }: { offering: Offering; priority?: boolean; snap?: boolean }) {
  return (
    <Link href={`${COPY[o.kind].path}/${o.id}`} className={`group block ${snap ? "snap-start" : ""}`}>
      <PhotoCarousel
        photos={o.photos}
        alt={o.title}
        priority={priority}
        aspect="aspect-[20/19]"
        rounded="rounded-[18px]"
        dotsOnHover
        sizes="(max-width: 550px) 45vw, (max-width: 950px) 30vw, (max-width: 1440px) 18vw, 14vw"
      />
      <div className="mt-2.5 text-[13px] leading-[18px] md:text-[15px] md:leading-5">
        <h3 className="line-clamp-2 font-medium">{o.title}</h3>
        <p className="truncate text-[13px] text-zinc-500 md:text-sm dark:text-zinc-400">
          {o.city}
          {o.rating_avg != null && (
            <>
              {" · "}
              <Star size={10} className="-mt-0.5 inline fill-current" /> {formatRating(o.rating_avg)}
            </>
          )}
        </p>
        <p className="truncate text-[13px] text-zinc-500 md:text-sm dark:text-zinc-400">
          From {formatMoney(o.price)} {unitLabel(o.price_unit)}
        </p>
      </div>
    </Link>
  );
}

function OfferingsSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="mb-6 flex gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-10 w-28 rounded-full bg-zinc-200 dark:bg-zinc-700" />
        ))}
      </div>
      {Array.from({ length: 2 }, (_, r) => (
        <div key={r} className="py-5">
          <div className="mb-4 h-6 w-64 rounded bg-zinc-200 dark:bg-zinc-700" />
          <div className="grid grid-cols-2 gap-3 min-[950px]:grid-cols-5 min-[1440px]:grid-cols-7">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="aspect-square rounded-2xl bg-zinc-200 dark:bg-zinc-700" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
