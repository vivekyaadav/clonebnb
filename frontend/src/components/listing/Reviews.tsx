"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { CircleCheck, KeyRound, Map as MapIcon, MessageSquare, SprayCan, Star, Tag } from "lucide-react";
import { useState } from "react";

import { Avatar } from "@/components/ui/Avatar";
import { SECONDARY_BUTTON } from "@/components/ui/buttons";
import { Modal } from "@/components/ui/Modal";
import { api, type ListingDetail, type Review } from "@/lib/api";
import { formatRating, monthYear, plural } from "@/lib/format";

const SUB_RATINGS = [
  { key: "cleanliness", label: "Cleanliness", Icon: SprayCan },
  { key: "accuracy", label: "Accuracy", Icon: CircleCheck },
  { key: "check_in", label: "Check-in", Icon: KeyRound },
  { key: "communication", label: "Communication", Icon: MessageSquare },
  { key: "location", label: "Location", Icon: MapIcon },
  { key: "value", label: "Value", Icon: Tag },
] as const;

function ReviewItem({ review, card = false }: { review: Review; card?: boolean }) {
  return (
    <article className={card ? "w-[85%] shrink-0 snap-start rounded-xl border border-zinc-200 p-5 dark:border-zinc-800" : ""}>
      <div className="flex items-center gap-3">
        <Avatar id={review.author.id} name={review.author.name} size={44} />
        <div>
          <p className="font-semibold">{review.author.name.split(" ")[0]}</p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{monthYear(review.created_at)}</p>
        </div>
      </div>
      <p className="mt-3 flex items-center gap-0.5" aria-label={`${review.rating} stars`}>
        {Array.from({ length: 5 }, (_, i) => (
          <Star key={i} size={10} className={i < review.rating ? "fill-current" : "fill-zinc-300 stroke-zinc-300 dark:fill-zinc-600 dark:stroke-zinc-600"} />
        ))}
      </p>
      <p className={`mt-2 leading-6 ${card ? "line-clamp-5 text-[15px]" : ""}`}>{review.body}</p>
    </article>
  );
}

export function Reviews({ listing }: { listing: ListingDetail }) {
  const [open, setOpen] = useState(false);
  const first = useQuery({ queryKey: ["reviews", listing.id, "first"], queryFn: () => api.reviews(listing.id, null, 6) });
  const all = useInfiniteQuery({
    queryKey: ["reviews", listing.id, "all"],
    queryFn: ({ pageParam }) => api.reviews(listing.id, pageParam, 20),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: open,
  });

  if (listing.review_count === 0 || !listing.ratings) {
    return (
      <section id="reviews" className="border-t border-zinc-200 py-12 dark:border-zinc-800">
        <h2 className="flex items-center gap-2 text-[22px] font-semibold">
          <Star size={18} className="fill-current" /> No reviews (yet)
        </h2>
        <p className="mt-2 text-zinc-500 dark:text-zinc-400">This place is new. Be one of the first to stay here.</p>
      </section>
    );
  }
  const r = listing.ratings;
  const total = listing.review_count;

  return (
    <section id="reviews" className="border-t border-zinc-200 py-12 dark:border-zinc-800">
      <h2 className="flex items-center gap-2 text-[22px] font-semibold">
        <Star size={18} className="fill-current" /> {formatRating(listing.rating_avg)} · {plural(total, "review")}
      </h2>

      {/* Phones: sub-ratings as a swipeable strip, reviews as swipeable cards (Airbnb app). */}
      <div className="-mx-6 mt-6 flex snap-x gap-0 overflow-x-auto scroll-px-6 px-6 pb-2 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden">
        {SUB_RATINGS.map(({ key, label, Icon }, i) => (
          <div key={key} className={`flex w-28 shrink-0 snap-start flex-col justify-between px-4 ${i ? "border-l border-zinc-200 dark:border-zinc-800" : "pl-0"}`}>
            <p className="text-sm font-semibold">{label}</p>
            <p className="font-semibold">{r[key].toFixed(1)}</p>
            <Icon size={24} strokeWidth={1.3} className="mt-4" />
          </div>
        ))}
      </div>
      <div className="-mx-6 mt-8 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-6 px-6 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden">
        {first.data?.items.map((rev) => <ReviewItem key={rev.id} review={rev} card />)}
      </div>

      <div className="mt-8 hidden grid-cols-2 gap-6 border-b md:grid border-zinc-200 pb-10 sm:grid-cols-4 lg:grid-cols-7 lg:gap-0 lg:divide-x lg:divide-zinc-200 dark:border-zinc-800">
        <div className="col-span-2 sm:col-span-4 lg:col-span-1 lg:pr-6">
          <p className="mb-2 text-sm font-semibold">Overall rating</p>
          {[5, 4, 3, 2, 1].map((star) => (
            <div key={star} className="flex items-center gap-2 text-xs">
              <span className="w-2">{star}</span>
              <span className="h-1 flex-1 rounded-full bg-zinc-200 dark:bg-zinc-800">
                <span className="block h-1 rounded-full bg-zinc-900 dark:bg-zinc-100" style={{ width: `${((r.distribution[star] ?? 0) / total) * 100}%` }} />
              </span>
            </div>
          ))}
        </div>
        {SUB_RATINGS.map(({ key, label, Icon }) => (
          <div key={key} className="flex flex-col justify-between lg:px-6">
            <div>
              <p className="text-sm font-semibold">{label}</p>
              <p className="text-lg font-semibold">{r[key].toFixed(1)}</p>
            </div>
            <Icon size={28} strokeWidth={1.3} className="mt-6" />
          </div>
        ))}
      </div>

      <div className="mt-10 hidden grid-cols-1 gap-x-20 gap-y-10 md:grid md:grid-cols-2">
        {first.data?.items.map((rev) => <ReviewItem key={rev.id} review={rev} />)}
      </div>
      {total > 6 && (
        <button onClick={() => setOpen(true)} className={`mt-8 md:mt-10 ${SECONDARY_BUTTON}`}>
          Show all {total} reviews
        </button>
      )}

      <Modal open={open} onClose={() => setOpen(false)} size="lg" title={`${formatRating(listing.rating_avg)} · ${plural(total, "review")}`}>
        <div className="space-y-10 p-6 md:p-10">
          {all.data?.pages.flatMap((p) => p.items).map((rev) => <ReviewItem key={rev.id} review={rev} />)}
          {all.hasNextPage && (
            <button
              onClick={() => all.fetchNextPage()}
              disabled={all.isFetchingNextPage}
              className="rounded-lg border border-zinc-900 px-6 py-3 font-semibold hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-100 dark:hover:bg-zinc-800"
            >
              {all.isFetchingNextPage ? "Loading…" : "Show more reviews"}
            </button>
          )}
        </div>
      </Modal>
    </section>
  );
}
