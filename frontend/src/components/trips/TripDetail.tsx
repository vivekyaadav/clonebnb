"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { PriceBreakdown } from "@/components/booking/PriceBreakdown";
import { ReviewModal } from "@/components/reviews/ReviewModal";
import { usePendingReviews } from "@/components/reviews/usePendingReviews";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { api, ApiError } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { formatStay, fromISODate, shortDate, today } from "@/lib/dates";
import type { PendingReview } from "@/lib/social-api";

import { LoginPrompt } from "./LoginPrompt";
import { useCancelBooking } from "./useCancelBooking";

/** Booking detail; with ?confirmed=1 it doubles as the post-checkout confirmation. */
export function TripDetail({ id }: { id: string }) {
  const confirmed = useSearchParams().get("confirmed") === "1";
  const me = useMe();
  const booking = useQuery({ queryKey: ["booking", id], queryFn: () => api.booking(id), enabled: !!me.data });
  const [confirmCancel, setConfirmCancel] = useState(false);
  const cancel = useCancelBooking();
  const pending = usePendingReviews();
  const [reviewing, setReviewing] = useState<PendingReview | null>(null);

  if (me.isPending) return null;
  if (!me.data) return <div className="mx-auto max-w-[1120px] px-6"><LoginPrompt title="Log in to see this trip" text="Trips are visible to the guest and the host." /></div>;
  if (booking.isPending) return <div className="mx-auto mt-10 h-96 max-w-[1120px] animate-pulse rounded-xl bg-zinc-100" />;
  if (booking.isError) {
    const status = booking.error instanceof ApiError ? booking.error.status : 0;
    return (
      <div className="py-32 text-center">
        <h1 className="text-2xl font-semibold">{status === 404 || status === 403 ? "Trip not found" : "Something went wrong"}</h1>
        <Link href="/trips" className="mt-6 inline-block font-semibold underline">Back to trips</Link>
      </div>
    );
  }

  const b = booking.data;
  const upcoming = b.status === "confirmed" && fromISODate(b.check_in) > today();
  const reviewable = pending.data?.find((p) => p.booking_id === b.id) ?? null;
  const quote = { ...b, subtotal: b.nightly_rate * b.nights };

  return (
    <div className="mx-auto max-w-[1120px] px-6 pb-16 pt-10 md:px-10 xl:px-0">
      {confirmed && b.status === "confirmed" && (
        <div role="status" className="mb-10 flex items-start gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
          <CircleCheck className="shrink-0 text-emerald-600" size={28} />
          <div>
            <h1 className="text-[26px] font-semibold">Your reservation is confirmed</h1>
            <p className="mt-1 text-zinc-700">You&apos;re going to {b.listing.city}! A confirmation has been sent to your inbox.</p>
          </div>
        </div>
      )}
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div>
          <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-zinc-100">
            {b.listing.photo_key && <Image src={b.listing.photo_key} alt={b.listing.title} fill priority sizes="(max-width: 1024px) 100vw, 700px" className="object-cover" />}
          </div>
          <div className="mt-6 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-[26px] font-semibold">{b.listing.title}</h2>
              <p className="text-zinc-500">{b.listing.city}, {b.listing.state}, {b.listing.country}</p>
            </div>
            <StatusBadge status={b.status} />
          </div>
          <dl className="mt-8 grid grid-cols-2 gap-6 border-y border-zinc-200 py-8">
            <div><dt className="text-sm font-semibold">Check-in</dt><dd className="text-lg">{shortDate(b.check_in, true)}</dd></div>
            <div><dt className="text-sm font-semibold">Checkout</dt><dd className="text-lg">{shortDate(b.check_out, true)}</dd></div>
            <div><dt className="text-sm font-semibold">Guests</dt><dd>{b.guests}</dd></div>
            <div><dt className="text-sm font-semibold">Confirmation code</dt><dd className="font-mono text-sm">{b.id.slice(-10).toUpperCase()}</dd></div>
            <div><dt className="text-sm font-semibold">Booked by</dt><dd>{b.guest_name}</dd></div>
            <div><dt className="text-sm font-semibold">Booked on</dt><dd>{shortDate(b.created_at.slice(0, 10), true)}</dd></div>
          </dl>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link href={`/rooms/${b.listing_id}`} className="rounded-lg border border-zinc-900 px-6 py-3 font-semibold hover:bg-zinc-50">View listing</Link>
            <Link href="/trips" className="rounded-lg px-6 py-3 font-semibold underline hover:bg-zinc-100">All trips</Link>
            {reviewable && (
              <button onClick={() => setReviewing(reviewable)} className="rounded-lg bg-brand px-6 py-3 font-semibold text-white hover:brightness-95">
                Write a review
              </button>
            )}
            {upcoming && (
              <button onClick={() => setConfirmCancel(true)} className="rounded-lg px-6 py-3 font-semibold text-red-700 underline hover:bg-red-50">
                Cancel reservation
              </button>
            )}
          </div>
        </div>
        <aside>
          <div className="rounded-xl border border-zinc-200 p-6">
            <h3 className="mb-6 text-[22px] font-semibold">{b.status === "cancelled" ? "Price details (refunded)" : "Total paid"}</h3>
            <PriceBreakdown quote={quote} totalLabel="Total (INR)" />
            <p className="mt-4 text-sm text-zinc-500">Paid with a demo card · {formatStay(b.check_in, b.check_out)}</p>
          </div>
        </aside>
      </div>
      <ReviewModal stay={reviewing} onClose={() => setReviewing(null)} />
      <ConfirmDialog
        open={confirmCancel}
        title="Cancel reservation"
        message="Your nights will be released and you'll get a full refund."
        confirmLabel="Cancel reservation"
        busy={cancel.isPending}
        error={cancel.error ? (cancel.error as Error).message : null}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => cancel.mutate(b.id, { onSuccess: () => setConfirmCancel(false) })}
      />
    </div>
  );
}
