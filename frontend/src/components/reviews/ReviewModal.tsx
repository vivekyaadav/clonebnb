"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import { useState } from "react";

import { useToast } from "@/components/notifications/Toaster";
import { Modal } from "@/components/ui/Modal";
import { ApiError } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { social, SUB_RATINGS, type PendingReview, type ReviewIn, type SubRating } from "@/lib/social-api";

import { StarInput } from "./StarInput";

const SUB_LABELS: Record<SubRating, string> = {
  cleanliness: "Cleanliness",
  accuracy: "Accuracy",
  check_in: "Check-in",
  communication: "Communication",
  location: "Location",
  value: "Value",
};
const MIN_BODY = 10;
const MAX_BODY = 2000;

const emptyRatings = () => Object.fromEntries(SUB_RATINGS.map((k) => [k, 0])) as Record<SubRating, number>;

/** Review form for one completed stay: overall stars, six sub-ratings and a written review. */
export function ReviewModal({ stay, onClose }: { stay: PendingReview | null; onClose: () => void }) {
  return (
    <Modal open={!!stay} onClose={onClose} title="Write a review" size="lg">
      {stay && <ReviewForm key={stay.booking_id} stay={stay} onDone={onClose} />}
    </Modal>
  );
}

function ReviewForm({ stay, onDone }: { stay: PendingReview; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [subs, setSubs] = useState(emptyRatings);
  const [body, setBody] = useState("");
  const [tried, setTried] = useState(false);

  const submit = useMutation({
    mutationFn: (r: ReviewIn) => social.createReview(r),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pending-reviews"] });
      qc.invalidateQueries({ queryKey: ["listing", stay.listing_id] });
      qc.invalidateQueries({ queryKey: ["reviews", stay.listing_id] });
      toast.show({ title: "Thanks for your review!", body: `Your review of ${stay.listing_title} is live.`, href: `/rooms/${stay.listing_id}` });
      onDone();
    },
    onError: (e) => {
      // Already reviewed (409) or not reviewable (403): the pending list is stale.
      if (e instanceof ApiError && (e.status === 409 || e.status === 403)) qc.invalidateQueries({ queryKey: ["pending-reviews"] });
    },
  });

  const trimmed = body.trim();
  const missing = rating === 0 || SUB_RATINGS.some((k) => subs[k] === 0);
  const bodyError =
    trimmed.length < MIN_BODY ? `Please write at least ${MIN_BODY} characters.` : trimmed.length > MAX_BODY ? `Keep it under ${MAX_BODY} characters.` : null;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (missing || bodyError) return;
    submit.mutate({ booking_id: stay.booking_id, rating, body: trimmed, ...subs });
  };

  const err = submit.error instanceof ApiError ? submit.error : null;
  return (
    <form onSubmit={onSubmit} className="p-6 md:p-8">
      <div className="flex items-center gap-4">
        <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
          {stay.photo_key && <Image src={stay.photo_key} alt={stay.listing_title} fill sizes="80px" className="object-cover" />}
        </div>
        <div className="min-w-0">
          <p className="truncate font-semibold">{stay.listing_title}</p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{stay.city} · checked out {shortDate(stay.checkout_date, true)}</p>
        </div>
      </div>

      <section className="mt-8">
        <h3 className="text-lg font-semibold">How was your stay overall?</h3>
        <div className="mt-3">
          <StarInput label="Overall rating" value={rating} onChange={setRating} size={36} />
        </div>
      </section>

      <section className="mt-8 grid gap-x-10 gap-y-5 sm:grid-cols-2">
        {SUB_RATINGS.map((k) => (
          <div key={k}>
            <p className="mb-1 font-medium">{SUB_LABELS[k]}</p>
            <StarInput label={SUB_LABELS[k]} value={subs[k]} onChange={(v) => setSubs((s) => ({ ...s, [k]: v }))} size={22} />
          </div>
        ))}
      </section>
      {tried && missing && <p className="mt-3 text-sm text-red-600 dark:text-red-400">Please rate every category.</p>}

      <section className="mt-8">
        <label htmlFor="review-body" className="text-lg font-semibold">Write a public review</label>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Tell future guests what you loved and anything else they should know.</p>
        <textarea
          id="review-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={6}
          maxLength={MAX_BODY}
          className="mt-3 w-full rounded-lg border border-zinc-400 p-3 outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 dark:border-zinc-600 dark:bg-transparent dark:focus:border-zinc-100 dark:focus:ring-zinc-100"
        />
        <div className="mt-1 flex justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <span className="text-red-600 dark:text-red-400">{tried && bodyError}</span>
          <span>{trimmed.length}/{MAX_BODY}</span>
        </div>
      </section>

      {err && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:text-red-300 dark:bg-red-950/40">
          {err.status === 409
            ? "You've already reviewed this stay."
            : err.status === 403
              ? "This stay can't be reviewed (it isn't yours or hasn't been completed yet)."
              : err.message}
        </p>
      )}

      <div className="mt-6 flex justify-end border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <button
          type="submit"
          disabled={submit.isPending}
          className="rounded-lg bg-brand px-8 py-3 font-semibold text-white hover:brightness-95 disabled:opacity-50"
        >
          {submit.isPending ? "Submitting…" : "Submit review"}
        </button>
      </div>
    </form>
  );
}
