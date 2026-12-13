"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { OfferingCardView } from "@/components/offerings/OfferingsPage";
import { api, type Offering } from "@/lib/api";

import { allListings, buildRows, HomeRowsSkeleton } from "./HomeRows";
import { CardRow, ListingRow } from "./ListingRow";

type OfferingRow = { title: string; subtitle: string; href: string; items: Offering[] };

/**
 * The "All" tab: homes, experiences and services on one page. Home rows (by destination,
 * as on the Homes tab) alternate with experience and service rows, best rated first.
 */
export function AllRows() {
  const homes = useQuery({ queryKey: ["listings", "all"], queryFn: allListings, staleTime: 60_000 });
  const experiences = useQuery({ queryKey: ["offerings", "experience"], queryFn: () => api.offerings("experience"), staleTime: 60_000 });
  const services = useQuery({ queryKey: ["offerings", "service"], queryFn: () => api.offerings("service"), staleTime: 60_000 });

  if (homes.isError || experiences.isError || services.isError) {
    return <p className="py-20 text-center text-zinc-500 dark:text-zinc-400">Couldn&apos;t load this page. Please refresh.</p>;
  }
  if (!homes.data || !experiences.data || !services.data) return <HomeRowsSkeleton />;

  const homeRows = buildRows(homes.data);
  const offeringRows: OfferingRow[] = [
    { title: "Experiences guests love", subtitle: "Top-rated activities hosted by locals", href: "/experiences", items: experiences.data.slice(0, 12) },
    { title: "Services for your stay", subtitle: "Chefs, photographers, massages and more", href: "/services", items: services.data.slice(0, 12) },
    { title: "More experiences", subtitle: "Food, culture, nature and craft across India", href: "/experiences", items: experiences.data.slice(12) },
  ].filter((r) => r.items.length > 0);

  // homes, offering, homes, offering, ... then whatever is left of either list
  const rows = [];
  for (let i = 0; i < Math.max(homeRows.length, offeringRows.length); i++) {
    if (homeRows[i]) rows.push(<ListingRow key={`h${i}`} {...homeRows[i]} priority={i === 0} />);
    const o = offeringRows[i];
    if (o)
      rows.push(
        <CardRow key={`o${i}`} title={o.title} subtitle={o.subtitle} href={o.href}>
          {o.items.map((item) => (
            <OfferingCardView key={item.id} offering={item} snap />
          ))}
        </CardRow>,
      );
  }
  return (
    <>
      {rows}
      <div className="flex flex-wrap justify-center gap-3 py-8">
        {[
          ["/?all=1", "Show all homes"],
          ["/experiences", "All experiences"],
          ["/services", "All services"],
        ].map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="rounded-lg border border-zinc-900 px-6 py-3 font-semibold hover:bg-zinc-100 dark:border-zinc-100 dark:hover:bg-zinc-800"
          >
            {label}
          </Link>
        ))}
      </div>
    </>
  );
}
