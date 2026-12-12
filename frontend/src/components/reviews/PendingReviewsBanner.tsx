"use client";

import { Star } from "lucide-react";
import Image from "next/image";

import { shortDate } from "@/lib/dates";
import type { PendingReview } from "@/lib/social-api";

/** "Reviews to write" strip shown at the top of Trips. */
export function PendingReviewsBanner({ pending, onWrite }: { pending: PendingReview[]; onWrite: (p: PendingReview) => void }) {
  if (pending.length === 0) return null;
  return (
    <section className="mb-10 rounded-2xl border border-zinc-200 p-6 dark:border-zinc-800">
      <div className="flex items-center gap-2">
        <Star size={18} className="fill-current" />
        <h2 className="text-lg font-semibold">Reviews to write ({pending.length})</h2>
      </div>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Your feedback helps hosts and future guests.</p>
      <ul className="mt-4 divide-y divide-zinc-200 dark:divide-zinc-800">
        {pending.map((p) => (
          <li key={p.booking_id} className="flex items-center gap-4 py-3">
            <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
              {p.photo_key && <Image src={p.photo_key} alt={p.listing_title} fill sizes="64px" className="object-cover" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{p.listing_title}</p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">{p.city} · checked out {shortDate(p.checkout_date, true)}</p>
            </div>
            <button onClick={() => onWrite(p)} className="shrink-0 rounded-lg border border-zinc-900 px-4 py-2 text-sm font-semibold hover:bg-zinc-50 dark:border-zinc-100 dark:hover:bg-zinc-800">
              Write a review
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
