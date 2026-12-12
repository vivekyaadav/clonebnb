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
  if (!me.data) return <div className="mx-auto max-w-[1280px] px-6 md:px-10 xl:px-20"><LoginPrompt title="Log in to see this trip" text="Trips are visible to the guest and the host." /></div>;
  if (booking.isPending) return <div className="mx-auto mt-10 h-96 max-w-[1120px] animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800" />;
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
    <div className="mx-auto w-full max-w-[1280px] px-6 pb-16 pt-8 md:px-10 md:pt-10 xl:px-20">
      {confirmed && b.status === "confirmed" && (
        <div role="status" className="mb-8 flex items-start gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/60 md:mb-10 md:p-6">
          <CircleCheck className="shrink-0 text-emerald-600 dark:text-emerald-400" size={28} />
          <div>
            <h1 className="text-[22px] font-semibold md:text-[26px]">Your reservation is confirmed</h1>
            <p className="mt-1 text-zinc-700 dark:text-zinc-300">You&apos;re going to {b.listing.city}! A confirmation has been sent to your inbox.</p>
          </div>
        </div>
      )}
      {/* ≥ 950px: details left, photo + payment summary right (sticky). Phones: one column, photo first. */}
      <div className="flex flex-col gap-8 min-[950px]:grid min-[950px]:grid-cols-[minmax(0,1fr)_400px] min-[950px]:gap-16">
        <div className="order-2 min-[950px]:order-1">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-[26px] font-semibold leading-tight md:text-[32px]">{b.listing.title}</h2>
              <p className="mt-1 text-zinc-500 dark:text-zinc-400">{b.listing.city}, {b.listing.state}, {b.listing.country}</p>
            </div>
            <StatusBadge status={b.status} />
          </div>
          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-6 border-y border-zinc-200 py-8 dark:border-zinc-800">
            <div><dt className="text-sm font-semibold">Check-in</dt><dd className="text-lg">{shortDate(b.check_in, true)}</dd></div>
            <div><dt className="text-sm font-semibold">Checkout</dt><dd className="text-lg">{shortDate(b.check_out, true)}</dd></div>
            <div><dt className="text-sm font-semibold">Guests</dt><dd className="text-zinc-600 dark:text-zinc-400">{b.guests}</dd></div>
            <div><dt className="text-sm font-semibold">Confirmation code</dt><dd className="font-mono text-sm text-zinc-600 dark:text-zinc-400">{b.id.slice(-10).toUpperCase()}</dd></div>
            <div><dt className="text-sm font-semibold">Booked by</dt><dd className="text-zinc-600 dark:text-zinc-400">{b.guest_name}</dd></div>
            <div><dt className="text-sm font-semibold">Booked on</dt><dd className="text-zinc-600 dark:text-zinc-400">{shortDate(b.created_at.slice(0, 10), true)}</dd></div>
          </dl>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-4">
            <Link href={`/rooms/${b.listing_id}`} className="rounded-lg border border-zinc-900 px-6 py-3 text-center font-semibold hover:bg-zinc-50 dark:border-zinc-200 dark:hover:bg-zinc-800">View listing</Link>
            <Link href="/trips" className="rounded-lg px-6 py-3 text-center font-semibold underline hover:bg-zinc-100 dark:hover:bg-zinc-800">All trips</Link>
            {reviewable && (
              <button onClick={() => setReviewing(reviewable)} className="rounded-lg bg-brand px-6 py-3 font-semibold text-white hover:brightness-95">
                Write a review
              </button>
            )}
            {upcoming && (
              <button onClick={() => setConfirmCancel(true)} className="rounded-lg px-6 py-3 font-semibold text-red-700 underline hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50">
                Cancel reservation
              </button>
            )}
          </div>
        </div>
        <aside className="order-1 min-[950px]:order-2">
          <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 min-[950px]:sticky min-[950px]:top-28 min-[950px]:shadow-[0_6px_16px_rgba(0,0,0,0.12)]">
            <div className="relative aspect-[16/10] bg-zinc-100 dark:bg-zinc-800">
              {b.listing.photo_key && <Image src={b.listing.photo_key} alt={b.listing.title} fill priority sizes="(max-width: 950px) 100vw, 400px" className="object-cover" />}
            </div>
            <div className="p-6">
              <h3 className="mb-6 text-[22px] font-semibold">{b.status === "cancelled" ? "Price details (refunded)" : "Total paid"}</h3>
              <PriceBreakdown quote={quote} totalLabel="Total (INR)" />
              <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">Paid with a demo card · {formatStay(b.check_in, b.check_out)}</p>
            </div>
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
