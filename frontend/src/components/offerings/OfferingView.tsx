"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, Clock, MapPin, Star, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { formatRating } from "@/components/home/ListingRow";
import { Avatar } from "@/components/ui/Avatar";
import { api } from "@/lib/api";
import { formatMoney, plural, yearsSince } from "@/lib/format";

import { unitLabel } from "./OfferingsPage";

const duration = (min: number) =>
  min < 60 ? `${min} min` : min % 60 ? `${Math.floor(min / 60)} hr ${min % 60} min` : plural(min / 60, "hour");

/**
 * Experience / service page: photo collage, host, description and a price card.
 * Offerings are a browse-only catalogue in this demo (homes are the bookable product),
 * so the card says so instead of opening a checkout.
 */
export function OfferingView({ id }: { id: string }) {
  const query = useQuery({ queryKey: ["offering", id], queryFn: () => api.offering(id) });
  if (query.isError) {
    return <p className="py-20 text-center text-zinc-500 dark:text-zinc-400">This page doesn&apos;t exist.</p>;
  }
  const o = query.data;
  if (!o) return <div className="mx-auto mt-10 h-[420px] max-w-[1120px] animate-pulse rounded-2xl bg-zinc-200 px-6 dark:bg-zinc-800" />;

  const back = o.kind === "experience" ? "/experiences" : "/services";
  const years = yearsSince(o.host.host_since);
  return (
    <div className="mx-auto max-w-[1120px] px-6 pb-16 md:px-10 md:pt-6">
      <Link href={back} className="mb-4 hidden items-center gap-1 text-sm font-medium underline-offset-2 hover:underline md:inline-flex">
        <ChevronLeft size={16} /> All {o.kind === "experience" ? "experiences" : "services"}
      </Link>

      {/* 1 large + 2 stacked photos */}
      <div className="-mx-6 grid h-[300px] grid-cols-3 grid-rows-2 gap-2 overflow-hidden md:mx-0 md:h-[440px] md:rounded-2xl">
        {o.photos.slice(0, 3).map((p, i) => (
          <div key={p.id} className={`relative bg-zinc-200 dark:bg-zinc-800 ${i === 0 ? "col-span-2 row-span-2" : ""}`}>
            <Image src={p.object_key} alt={`${o.title} — photo ${i + 1}`} fill priority={i === 0} sizes={i === 0 ? "(max-width: 768px) 70vw, 740px" : "(max-width: 768px) 35vw, 370px"} className="object-cover" />
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-12 md:grid-cols-[1fr_340px]">
        <div>
          <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{o.category}</p>
          <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-tight">{o.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[15px]">
            {o.rating_avg != null && (
              <>
                <Star size={14} className="fill-current" /> <span className="font-semibold">{formatRating(o.rating_avg)}</span>
                <span className="text-zinc-500 dark:text-zinc-400">({o.review_count})</span>
                <span aria-hidden>·</span>
              </>
            )}
            <span>
              {o.city}, {o.state}
            </span>
          </p>

          <div className="mt-6 flex items-center gap-4 border-y border-zinc-200 py-6 dark:border-zinc-800">
            <Avatar id={o.host.id} name={o.host.name} size={48} />
            <div>
              <p className="font-semibold">Hosted by {o.host.name}</p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {o.host.is_superhost ? "Superhost · " : ""}
                {years ? `${plural(years, "year")} hosting` : "New host"}
              </p>
            </div>
          </div>

          <ul className="mt-6 space-y-4">
            <Fact Icon={Clock} title={duration(o.duration_minutes)} text={o.kind === "experience" ? "Small group, unhurried pace" : "At your stay or nearby"} />
            <Fact Icon={Users} title={`Up to ${plural(o.max_guests, "guest")}`} text={`Priced per ${o.price_unit}`} />
            <Fact Icon={MapPin} title={o.city} text={o.state} />
          </ul>

          <h2 className="mt-10 text-[22px] font-semibold">What you&apos;ll do</h2>
          <p className="mt-3 max-w-prose leading-relaxed text-zinc-700 dark:text-zinc-300">{o.description}</p>
        </div>

        <aside className="md:sticky md:top-28 md:self-start">
          <div className="rounded-2xl border border-zinc-200 p-6 shadow-[0_6px_16px_rgba(0,0,0,0.12)] dark:border-zinc-700">
            <p className="text-[22px] font-semibold">
              From {formatMoney(o.price)} <span className="text-base font-normal">{unitLabel(o.price_unit)}</span>
            </p>
            <button
              type="button"
              disabled
              className="mt-5 w-full cursor-not-allowed rounded-lg bg-zinc-200 py-3.5 font-semibold text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
            >
              Booking coming soon
            </button>
            <p className="mt-3 text-center text-sm text-zinc-500 dark:text-zinc-400">
              In this demo only homes can be booked.{" "}
              <Link href={`/?q=${encodeURIComponent(o.city)}`} className="font-medium text-zinc-900 underline dark:text-zinc-100">
                Find a stay in {o.city}
              </Link>
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Fact({ Icon, title, text }: { Icon: typeof Clock; title: string; text: string }) {
  return (
    <li className="flex gap-4">
      <Icon size={24} strokeWidth={1.5} className="mt-0.5 shrink-0" />
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{text}</p>
      </div>
    </li>
  );
}
