"use client";

import { useQuery } from "@tanstack/react-query";
import { Luggage } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { PendingReviewsBanner } from "@/components/reviews/PendingReviewsBanner";
import { ReviewModal } from "@/components/reviews/ReviewModal";
import { usePendingReviews } from "@/components/reviews/usePendingReviews";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { api, type Booking } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { formatStay } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import type { PendingReview } from "@/lib/social-api";

import { LoginPrompt } from "./LoginPrompt";
import { useCancelBooking } from "./useCancelBooking";

type Tab = "upcoming" | "past" | "cancelled";

/** Shared page frame for the account pages: Airbnb's 24/40/80px gutters, max 1280px. */
export const pageFrame = "mx-auto w-full max-w-[1280px] px-6 pb-16 pt-8 md:px-10 md:pt-10 xl:px-20";
export const pageTitle = "text-[26px] font-semibold leading-tight md:text-[32px]";

export function TripsView() {
  const me = useMe();
  const trips = useQuery({ queryKey: ["trips"], queryFn: api.trips, enabled: !!me.data });
  const [tab, setTab] = useState<Tab>("upcoming");
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const cancel = useCancelBooking();
  const pending = usePendingReviews();
  const pendingByBooking = new Map((pending.data ?? []).map((p) => [p.booking_id, p]));
  const [reviewing, setReviewing] = useState<PendingReview | null>(null);

  const list = trips.data?.[tab] ?? [];

  return (
    <div className={pageFrame}>
      <h1 className={`mb-6 md:mb-8 ${pageTitle}`}>Trips</h1>
      {me.isPending ? null : !me.data ? (
        <LoginPrompt title="No trips booked… yet!" text="Log in to see your upcoming and past trips." />
      ) : (
        <>
          <PendingReviewsBanner pending={pending.data ?? []} onWrite={setReviewing} />
          {/* tabs scroll sideways on narrow phones instead of wrapping */}
          <div className="no-scrollbar -mx-6 overflow-x-auto px-6 md:mx-0 md:px-0">
            <div className="min-w-max md:min-w-0">
              <Tabs<Tab>
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: "upcoming", label: "Upcoming", count: trips.data?.upcoming.length },
                  { value: "past", label: "Past", count: trips.data?.past.length },
                  { value: "cancelled", label: "Cancelled", count: trips.data?.cancelled.length },
                ]}
              />
            </div>
          </div>
          {trips.isPending ? (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => <div key={i} className="h-72 animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800" />)}
            </div>
          ) : trips.isError ? (
            <p className="mt-8 text-zinc-500 dark:text-zinc-400">Couldn&apos;t load trips. Please refresh.</p>
          ) : list.length === 0 ? (
            <EmptyTrips tab={tab} />
          ) : tab === "upcoming" ? (
            <ul className="mt-8 space-y-6">
              {list.map((b) => (
                <li key={b.id}>
                  <UpcomingTripCard booking={b} onCancel={() => setCancelling(b)} />
                </li>
              ))}
            </ul>
          ) : (
            <section className="mt-8">
              <h2 className="mb-6 text-[22px] font-semibold">{tab === "past" ? "Where you've been" : "Cancelled trips"}</h2>
              <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {list.map((b) => (
                  <li key={b.id}>
                    <TripCard
                      booking={b}
                      onReview={tab === "past" && pendingByBooking.has(b.id) ? () => setReviewing(pendingByBooking.get(b.id)!) : undefined}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      <ReviewModal stay={reviewing} onClose={() => setReviewing(null)} />
      <ConfirmDialog
        open={!!cancelling}
        title="Cancel reservation"
        message={cancelling && <>Cancel your stay at <strong>{cancelling.listing.title}</strong> ({formatStay(cancelling.check_in, cancelling.check_out)})? Free cancellation applies before check-in.</>}
        confirmLabel="Cancel reservation"
        busy={cancel.isPending}
        error={cancel.error ? (cancel.error as Error).message : null}
        onClose={() => { setCancelling(null); cancel.reset(); }}
        onConfirm={() => cancelling && cancel.mutate(cancelling.id, { onSuccess: () => setCancelling(null) })}
      />
    </div>
  );
}

function EmptyTrips({ tab }: { tab: Tab }) {
  return (
    <div className="mt-8 rounded-2xl border border-zinc-200 p-8 dark:border-zinc-800 md:p-10">
      <Luggage className="h-10 w-10 text-brand" strokeWidth={1.5} aria-hidden />
      <h2 className="mt-4 text-[22px] font-semibold">
        {tab === "upcoming" ? "No trips booked… yet!" : tab === "past" ? "No past trips" : "No cancelled trips"}
      </h2>
      <p className="mt-2 max-w-md text-zinc-500 dark:text-zinc-400">Time to dust off your bags and start planning your next adventure.</p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
      >
        Start searching
      </Link>
    </div>
  );
}

/** Large Airbnb-style upcoming trip: details left, photo right (photo on top on phones). */
function UpcomingTripCard({ booking: b, onCancel }: { booking: Booking; onCancel: () => void }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-col-reverse md:flex-row">
        <div className="flex flex-1 flex-col p-6 md:p-8">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[22px] font-semibold leading-tight">{b.listing.city}</p>
              <p className="mt-1 truncate text-zinc-500 dark:text-zinc-400">{b.listing.title}</p>
            </div>
            <StatusBadge status={b.status} />
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-zinc-200 pt-6 text-sm dark:border-zinc-800">
            <div>
              <dt className="font-semibold">Dates</dt>
              <dd className="mt-1 text-zinc-600 dark:text-zinc-400">{formatStay(b.check_in, b.check_out)}</dd>
            </div>
            <div>
              <dt className="font-semibold">Guests</dt>
              <dd className="mt-1 text-zinc-600 dark:text-zinc-400">{b.guests} guest{b.guests === 1 ? "" : "s"}</dd>
            </div>
            <div className="col-span-2">
              <dt className="font-semibold">Total</dt>
              <dd className="mt-1 text-zinc-600 dark:text-zinc-400">{formatMoney(b.total)}</dd>
            </div>
          </dl>
          <div className="mt-auto flex flex-wrap items-center gap-4 pt-6">
            <Link
              href={`/trips/${b.id}`}
              className="rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              View reservation
            </Link>
            <button onClick={onCancel} className="text-sm font-semibold underline">Cancel reservation</button>
          </div>
        </div>
        <Link href={`/trips/${b.id}`} className="relative block aspect-[16/10] bg-zinc-100 dark:bg-zinc-800 md:aspect-auto md:w-[45%] md:min-h-72">
          {b.listing.photo_key && (
            <Image src={b.listing.photo_key} alt={b.listing.title} fill sizes="(max-width: 768px) 100vw, 45vw" className="object-cover" />
          )}
        </Link>
      </div>
    </article>
  );
}

/** Compact past/cancelled trip: thumbnail + city, dates. */
export function TripCard({ booking: b, onCancel, onReview }: { booking: Booking; onCancel?: () => void; onReview?: () => void }) {
  return (
    <div>
      <Link href={`/trips/${b.id}`} className="group flex items-center gap-4 sm:block">
        <div className="relative aspect-square w-24 shrink-0 overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800 sm:aspect-[4/3] sm:w-full">
          {b.listing.photo_key && (
            <Image src={b.listing.photo_key} alt={b.listing.title} fill sizes="(max-width: 640px) 96px, 33vw" className="object-cover transition group-hover:scale-[1.02]" />
          )}
          <span className="absolute left-3 top-3 hidden sm:block"><StatusBadge status={b.status} /></span>
        </div>
        <div className="min-w-0 sm:mt-3">
          <p className="font-semibold">{b.listing.city}</p>
          <p className="truncate text-zinc-500 dark:text-zinc-400">{b.listing.title}</p>
          <p className="text-zinc-500 dark:text-zinc-400">{formatStay(b.check_in, b.check_out)} · {b.guests} guest{b.guests === 1 ? "" : "s"}</p>
          <p className="mt-1"><span className="font-semibold">{formatMoney(b.total)}</span> total</p>
        </div>
      </Link>
      {onCancel && (
        <button onClick={onCancel} className="mt-2 text-sm font-semibold underline">Cancel reservation</button>
      )}
      {onReview && (
        <button onClick={onReview} className="mt-3 rounded-lg border border-zinc-900 px-4 py-2 text-sm font-semibold hover:bg-zinc-50 dark:border-zinc-200 dark:hover:bg-zinc-800">
          Write a review
        </button>
      )}
    </div>
  );
}
