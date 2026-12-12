"use client";

import { useQuery } from "@tanstack/react-query";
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

export function TripsView() {
  const me = useMe();
  const trips = useQuery({ queryKey: ["trips"], queryFn: api.trips, enabled: !!me.data });
  const [tab, setTab] = useState<Tab>("upcoming");
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const cancel = useCancelBooking();
  const pending = usePendingReviews();
  const pendingByBooking = new Map((pending.data ?? []).map((p) => [p.booking_id, p]));
  const [reviewing, setReviewing] = useState<PendingReview | null>(null);

  return (
    <div className="px-6 pb-16 pt-10 md:px-10 xl:px-20">
      <h1 className="mb-8 text-[32px] font-semibold">Trips</h1>
      {me.isPending ? null : !me.data ? (
        <LoginPrompt title="No trips booked… yet!" text="Log in to see your upcoming and past trips." />
      ) : (
        <>
          <PendingReviewsBanner pending={pending.data ?? []} onWrite={setReviewing} />
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "upcoming", label: "Upcoming", count: trips.data?.upcoming.length },
              { value: "past", label: "Past", count: trips.data?.past.length },
              { value: "cancelled", label: "Cancelled", count: trips.data?.cancelled.length },
            ]}
          />
          {trips.isPending ? (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => <div key={i} className="h-72 animate-pulse rounded-xl bg-zinc-100" />)}
            </div>
          ) : trips.isError ? (
            <p className="mt-8 text-zinc-500">Couldn&apos;t load trips. Please refresh.</p>
          ) : trips.data[tab].length === 0 ? (
            <div className="mt-10 border-b border-zinc-200 pb-12">
              <h2 className="text-[22px] font-semibold">
                {tab === "upcoming" ? "No trips booked… yet!" : tab === "past" ? "No past trips" : "No cancelled trips"}
              </h2>
              <p className="mt-2 text-zinc-500">Time to dust off your bags and start planning your next adventure.</p>
              <Link href="/" className="mt-6 inline-block rounded-lg border border-zinc-900 px-6 py-3 font-semibold hover:bg-zinc-50">
                Start searching
              </Link>
            </div>
          ) : (
            <ul className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {trips.data[tab].map((b) => (
                <li key={b.id}>
                  <TripCard
                    booking={b}
                    onCancel={tab === "upcoming" ? () => setCancelling(b) : undefined}
                    onReview={tab === "past" && pendingByBooking.has(b.id) ? () => setReviewing(pendingByBooking.get(b.id)!) : undefined}
                  />
                </li>
              ))}
            </ul>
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

export function TripCard({ booking: b, onCancel, onReview }: { booking: Booking; onCancel?: () => void; onReview?: () => void }) {
  return (
    <div>
      <Link href={`/trips/${b.id}`} className="block">
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-zinc-100">
          {b.listing.photo_key && (
            <Image src={b.listing.photo_key} alt={b.listing.title} fill sizes="(max-width: 640px) 100vw, 33vw" className="object-cover" />
          )}
          <span className="absolute left-3 top-3"><StatusBadge status={b.status} /></span>
        </div>
        <p className="mt-3 font-semibold">{b.listing.city}</p>
        <p className="truncate text-zinc-500">{b.listing.title}</p>
        <p className="text-zinc-500">{formatStay(b.check_in, b.check_out)} · {b.guests} guest{b.guests === 1 ? "" : "s"}</p>
        <p className="mt-1"><span className="font-semibold">{formatMoney(b.total)}</span> total</p>
      </Link>
      {onCancel && (
        <button onClick={onCancel} className="mt-2 text-sm font-semibold underline">Cancel reservation</button>
      )}
      {onReview && (
        <button onClick={onReview} className="mt-3 rounded-lg border border-zinc-900 px-4 py-2 text-sm font-semibold hover:bg-zinc-50">
          Write a review
        </button>
      )}
    </div>
  );
}
