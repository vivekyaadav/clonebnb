"use client";

import { useQuery } from "@tanstack/react-query";
import { Award, Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { formatRating } from "@/components/home/ListingRow";
import { Avatar } from "@/components/ui/Avatar";
import { api } from "@/lib/api";
import { plural, yearsSince } from "@/lib/format";

/**
 * "Find a co-host", like Airbnb's co-host network: experienced local hosts who could help
 * run someone else's place. Built from the property service's /cohosts (hosts with
 * published homes; Superhosts first). Messaging is a "Coming soon" page in this demo.
 */
export function CoHostDirectory() {
  const [city, setCity] = useState("");
  const all = useQuery({ queryKey: ["cohosts", ""], queryFn: () => api.cohosts(), staleTime: 60_000 });
  const filtered = useQuery({
    queryKey: ["cohosts", city],
    queryFn: () => api.cohosts(city),
    enabled: city !== "",
    staleTime: 60_000,
  });
  const hosts = city ? filtered.data : all.data;
  const cities = [...new Set((all.data ?? []).flatMap((h) => h.cities))].sort();

  return (
    <div className="mx-auto max-w-[1120px] px-6 py-12 md:px-10 md:py-16">
      <p className="text-sm font-semibold text-brand">Find a co-host</p>
      <h1 className="mt-2 max-w-3xl text-[32px] font-semibold leading-tight tracking-tight md:text-[44px]">
        Get help hosting from an experienced local host
      </h1>
      <p className="mt-4 max-w-prose text-lg text-zinc-500 dark:text-zinc-400">
        Co-hosts can set up your listing, manage bookings, message guests and look after your home, so you don&apos;t have to.
      </p>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-[22px] font-semibold">
          {hosts ? `${plural(hosts.length, "co-host")} ${city ? `in ${city}` : "across India"}` : "Co-hosts"}
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-zinc-500 dark:text-zinc-400">Where is your home?</span>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="rounded-full border border-zinc-300 bg-white px-4 py-2 font-medium dark:border-zinc-600 dark:bg-zinc-900"
          >
            <option value="">Anywhere</option>
            {cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>

      {!hosts ? (
        <div className="mt-6 grid animate-pulse gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-52 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
          ))}
        </div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {hosts.map((h) => {
            const years = yearsSince(h.host_since);
            return (
              <li key={h.id} className="flex flex-col rounded-2xl border border-zinc-200 p-6 dark:border-zinc-700">
                <div className="flex items-center gap-4">
                  <Avatar id={h.id} name={h.name} size={56} />
                  <div className="min-w-0">
                    <p className="truncate text-lg font-semibold">{h.name}</p>
                    <p className="flex items-center gap-1 text-sm text-zinc-500 dark:text-zinc-400">
                      {h.is_superhost && (
                        <>
                          <Award size={14} className="text-brand" /> Superhost ·{" "}
                        </>
                      )}
                      {years ? `${plural(years, "year")} hosting` : "New host"}
                    </p>
                  </div>
                </div>
                <dl className="mt-5 grid grid-cols-3 gap-2 border-y border-zinc-200 py-3 text-center dark:border-zinc-700">
                  <div>
                    <dt className="text-xs text-zinc-500 dark:text-zinc-400">Rating</dt>
                    <dd className="font-semibold">
                      {h.rating_avg != null ? (
                        <>
                          <Star size={12} className="-mt-0.5 inline fill-current" /> {formatRating(h.rating_avg)}
                        </>
                      ) : (
                        "New"
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500 dark:text-zinc-400">Reviews</dt>
                    <dd className="font-semibold">{h.review_count}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500 dark:text-zinc-400">Homes</dt>
                    <dd className="font-semibold">{h.listing_count}</dd>
                  </div>
                </dl>
                <p className="mt-3 line-clamp-2 text-sm text-zinc-500 dark:text-zinc-400">Hosts in {h.cities.join(", ")}</p>
                <Link
                  href="/messages"
                  className="mt-4 rounded-lg border border-zinc-900 py-2.5 text-center text-sm font-semibold hover:bg-zinc-100 dark:border-zinc-100 dark:hover:bg-zinc-800"
                >
                  Message {h.name.split(" ")[0]}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
