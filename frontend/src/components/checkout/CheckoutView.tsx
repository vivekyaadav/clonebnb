"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { PriceBreakdown } from "@/components/booking/PriceBreakdown";
import { DemoLoginModal } from "@/components/layout/DemoLoginModal";
import { api, ApiError } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { formatStay } from "@/lib/dates";
import { formatRating, plural, roomTypeLabel } from "@/lib/format";
import { randomId } from "@/lib/random-id";

/**
 * One idempotency key per stay attempt, kept in sessionStorage so a double click,
 * a retry after a network error or a page refresh re-sends the SAME key and the
 * server returns the existing booking instead of creating a second one.
 */
function idempotencyKey(scope: string) {
  const storageKey = `clonebnb:idem:${scope}`;
  let key = sessionStorage.getItem(storageKey);
  if (!key) {
    key = randomId();
    sessionStorage.setItem(storageKey, key);
  }
  return { key, clear: () => sessionStorage.removeItem(storageKey) };
}

const digits = (s: string) => s.replace(/\D/g, "");
const groupCard = (s: string) => digits(s).slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");

export function CheckoutView({ listingId }: { listingId: string }) {
  const sp = useSearchParams();
  const checkIn = sp.get("check_in") ?? "";
  const checkOut = sp.get("check_out") ?? "";
  const guests = Number(sp.get("guests") ?? "1");
  const stay = { listing_id: listingId, check_in: checkIn, check_out: checkOut, guests };
  const validParams = /^\d{4}-\d{2}-\d{2}$/.test(checkIn) && /^\d{4}-\d{2}-\d{2}$/.test(checkOut) && guests >= 1;

  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const [loginOpen, setLoginOpen] = useState(false);
  const [card, setCard] = useState("4242 4242 4242 4242");
  const [expiry, setExpiry] = useState("12/30");
  const [cvc, setCvc] = useState("123");

  const listing = useQuery({ queryKey: ["listing", listingId], queryFn: () => api.listing(listingId) });
  const quote = useQuery({
    queryKey: ["quote", stay],
    queryFn: () => api.quote(stay),
    enabled: validParams,
    retry: false,
  });

  const book = useMutation({
    mutationFn: () => {
      const idem = idempotencyKey(`${listingId}:${checkIn}:${checkOut}:${guests}`);
      return api.createBooking({ ...stay, idempotency_key: idem.key, card_number: digits(card) }).then((b) => {
        idem.clear(); // a later, separate booking of the same stay gets a fresh key
        return b;
      });
    },
    onSuccess: (b) => {
      qc.invalidateQueries({ queryKey: ["availability", listingId] });
      qc.invalidateQueries({ queryKey: ["trips"] });
      router.push(`/trips/${b.id}?confirmed=1`);
    },
    onError: (e) => {
      // dates are gone: the stored key belongs to a failed attempt, drop it
      if (e instanceof ApiError && (e.status === 409 || e.status === 400)) idempotencyKey(`${listingId}:${checkIn}:${checkOut}:${guests}`).clear();
    },
  });

  const cardOk = digits(card).length === 16 && /^\d{2}\/\d{2}$/.test(expiry) && /^\d{3,4}$/.test(cvc);
  const err = book.error instanceof ApiError ? book.error : null;
  const l = listing.data;

  if (!validParams) {
    return <Message title="Pick your dates first" body="Choose check-in and checkout dates on the listing." href={`/rooms/${listingId}`} />;
  }

  return (
    <div className="mx-auto max-w-[1120px] px-6 pb-16 pt-6 md:px-10 md:pt-10 xl:px-0">
      <div className="mb-10 flex items-center gap-4">
        <Link href={`/rooms/${listingId}`} aria-label="Back to listing" className="rounded-full p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800">
          <ChevronLeft size={20} />
        </Link>
        <h1 className="text-[26px] font-semibold md:text-[32px]">Confirm and pay</h1>
      </div>

      {/* Two columns from 950px (summary card sticky on the right); below that the
          summary card comes first, like Airbnb's mobile checkout. */}
      <div className="grid grid-cols-1 gap-10 min-[950px]:grid-cols-[minmax(0,1fr)_minmax(0,440px)] min-[950px]:gap-16 lg:gap-24">
        <div className="order-2 min-[950px]:order-1">
          <section className="border-b border-zinc-200 pb-8 dark:border-zinc-800">
            <h2 className="mb-6 text-[22px] font-semibold">Your trip</h2>
            <div className="flex justify-between">
              <div>
                <p className="font-semibold">Dates</p>
                <p>{formatStay(checkIn, checkOut)}</p>
              </div>
              <Link href={`/rooms/${listingId}`} className="font-semibold underline">Edit</Link>
            </div>
            <div className="mt-6 flex justify-between">
              <div>
                <p className="font-semibold">Guests</p>
                <p>{plural(guests, "guest")}</p>
              </div>
              <Link href={`/rooms/${listingId}`} className="font-semibold underline">Edit</Link>
            </div>
          </section>

          <section className="border-b border-zinc-200 py-8 dark:border-zinc-800">
            <h2 className="mb-6 text-[22px] font-semibold">Pay with</h2>
            <div className="overflow-hidden rounded-lg border border-zinc-400 dark:border-zinc-600">
              <label className="block border-b border-zinc-400 px-3 py-2 dark:border-zinc-600">
                <span className="block text-xs text-zinc-500 dark:text-zinc-400">Card number</span>
                <input inputMode="numeric" autoComplete="cc-number" value={card} onChange={(e) => setCard(groupCard(e.target.value))} className="w-full bg-transparent outline-none" />
              </label>
              <div className="grid grid-cols-2">
                <label className="block border-r border-zinc-400 px-3 py-2 dark:border-zinc-600">
                  <span className="block text-xs text-zinc-500 dark:text-zinc-400">Expiration</span>
                  <input value={expiry} onChange={(e) => setExpiry(e.target.value.slice(0, 5))} placeholder="MM/YY" className="w-full bg-transparent outline-none" />
                </label>
                <label className="block px-3 py-2">
                  <span className="block text-xs text-zinc-500 dark:text-zinc-400">CVC</span>
                  <input inputMode="numeric" value={cvc} onChange={(e) => setCvc(digits(e.target.value).slice(0, 4))} className="w-full bg-transparent outline-none" />
                </label>
              </div>
            </div>
            <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">Demo payment — no money moves. Use a card ending 0002 to simulate a decline.</p>
          </section>

          <section className="py-8">
            <h2 className="mb-3 text-[22px] font-semibold">Cancellation policy</h2>
            <p className="text-zinc-700 dark:text-zinc-300">Free cancellation before check-in. Cancel from My Trips.</p>
          </section>

          {err && (
            <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:text-red-300 dark:bg-red-950/40 dark:border-red-900">
              {err.status === 409 ? (
                <>
                  <p className="font-semibold">Those dates were just booked.</p>
                  <p className="mt-1">
                    Someone else reserved them a moment ago. <Link href={`/rooms/${listingId}`} className="font-semibold underline">Choose new dates</Link>
                  </p>
                </>
              ) : err.status === 402 ? (
                <p><span className="font-semibold">Your card was declined.</span> Try a different card.</p>
              ) : err.status === 401 ? (
                <p>Your session expired. Please log in again.</p>
              ) : (
                <p>{err.message}</p>
              )}
            </div>
          )}
          {book.error && !err && <p className="mb-6 text-sm text-red-600 dark:text-red-400">Network error — please try again (you won&apos;t be charged twice).</p>}

          {me.data ? (
            <button
              onClick={() => book.mutate()}
              disabled={!quote.data || !cardOk || book.isPending || book.isSuccess}
              className="w-full rounded-lg bg-brand py-4 text-lg font-semibold text-white hover:brightness-95 disabled:opacity-50 md:w-auto md:px-12"
            >
              {book.isPending || book.isSuccess ? "Confirming…" : "Confirm and pay"}
            </button>
          ) : (
            <div className="rounded-xl border border-zinc-200 p-6 dark:border-zinc-800">
              <p className="text-lg font-semibold">Log in to book</p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Pick a demo account — it takes one click.</p>
              <button onClick={() => setLoginOpen(true)} className="mt-4 rounded-lg bg-brand px-8 py-3 font-semibold text-white">Log in</button>
              <DemoLoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
            </div>
          )}
        </div>

        <aside className="order-1 min-[950px]:order-2">
          <div className="rounded-xl border border-zinc-200 p-6 min-[950px]:sticky min-[950px]:top-[104px] dark:border-zinc-800">
            {l && (
              <div className="flex gap-4 border-b border-zinc-200 pb-6 dark:border-zinc-800">
                <div className="relative h-24 w-28 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
                  {l.photos[0] && <Image src={l.photos[0].object_key} alt={l.title} fill sizes="112px" className="object-cover" />}
                </div>
                <div className="min-w-0">
                  <p className="line-clamp-2 font-semibold">{l.title}</p>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">{roomTypeLabel(l.room_type, l.property_type)}</p>
                  <p className="mt-1 flex items-center gap-1 text-sm">
                    <Star size={12} className="fill-current" /> {formatRating(l.rating_avg)}
                    {l.review_count > 0 && <span className="text-zinc-500 dark:text-zinc-400">({l.review_count})</span>}
                    {l.host.is_superhost && <span className="text-zinc-500 dark:text-zinc-400"> · Superhost</span>}
                  </p>
                </div>
              </div>
            )}
            <h2 className="my-6 text-[22px] font-semibold">Price details</h2>
            {quote.data ? (
              <PriceBreakdown quote={quote.data} totalLabel="Total (INR)" />
            ) : quote.isError ? (
              <div className="text-sm text-red-600 dark:text-red-400">
                <p>{(quote.error as Error).message}</p>
                <Link href={`/rooms/${listingId}`} className="mt-2 inline-block font-semibold underline">Change dates</Link>
              </div>
            ) : (
              <div className="h-32 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Message({ title, body, href }: { title: string; body: string; href: string }) {
  return (
    <div className="py-32 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-zinc-500 dark:text-zinc-400">{body}</p>
      <Link href={href} className="mt-6 inline-block rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white dark:bg-white dark:text-zinc-900">Back to listing</Link>
    </div>
  );
}
