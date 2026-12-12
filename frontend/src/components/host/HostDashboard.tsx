"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { House, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { LoginPrompt } from "@/components/trips/LoginPrompt";
import { pageFrame, pageTitle } from "@/components/trips/TripsView";
import { useCancelBooking } from "@/components/trips/useCancelBooking";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { api, type Booking, type ListingDetail } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { formatStay, fromISODate, today } from "@/lib/dates";
import { formatMoney } from "@/lib/format";

type Tab = "listings" | "reservations";

const th = "py-3 pr-4 font-medium";
const rowLink = "rounded-lg px-3 py-2 font-semibold underline hover:bg-zinc-100 dark:hover:bg-zinc-800";
const dangerLink = "rounded-lg px-3 py-2 font-semibold text-red-700 underline hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50";

export function HostDashboard() {
  const me = useMe();
  const isHost = !!me.data?.is_host;
  // Notification links point at /host?tab=reservations. Read once from the URL
  // (no useSearchParams Suspense boundary needed). Safe for hydration: the tabs
  // only render after useMe() reports a user, i.e. after hydration.
  const [tab, setTab] = useState<Tab>(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") === "reservations" ? "reservations" : "listings",
  );
  const listings = useQuery({ queryKey: ["host-listings"], queryFn: api.hostListings, enabled: isHost });
  const bookings = useQuery({ queryKey: ["host-bookings"], queryFn: () => api.hostBookings(), enabled: isHost });

  return (
    <div className={pageFrame}>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between md:mb-8">
        <h1 className={pageTitle}>{me.data ? `Welcome back, ${me.data.name.split(" ")[0]}` : "Host dashboard"}</h1>
        {isHost && (
          <Link
            href="/host/listings/new"
            className="flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-3 font-semibold text-white hover:bg-black dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <Plus size={18} /> Create listing
          </Link>
        )}
      </div>
      {me.isPending ? null : !me.data ? (
        <LoginPrompt title="Log in as a host" text="Pick one of the demo hosts to manage listings and reservations." />
      ) : !isHost ? (
        <div className="py-16">
          <House className="h-10 w-10 text-brand" strokeWidth={1.5} aria-hidden />
          <h2 className="mt-4 text-[22px] font-semibold">You&apos;re logged in as a guest</h2>
          <p className="mt-2 text-zinc-500 dark:text-zinc-400">Switch to a demo host account from the user menu to manage listings.</p>
        </div>
      ) : (
        <>
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "listings", label: "Listings", count: listings.data?.length },
              { value: "reservations", label: "Reservations", count: bookings.data?.length },
            ]}
          />
          <div className="mt-6 md:mt-8">{tab === "listings" ? <ListingsTable query={listings} /> : <Reservations query={bookings} />}</div>
        </>
      )}
    </div>
  );
}

function ListingsTable({ query }: { query: { data?: ListingDetail[]; isPending: boolean; isError: boolean } }) {
  const qc = useQueryClient();
  const [deleting, setDeleting] = useState<ListingDetail | null>(null);
  const del = useMutation({
    mutationFn: api.deleteListing,
    onSuccess: (_v, id) => {
      qc.invalidateQueries({ queryKey: ["host-listings"] });
      qc.invalidateQueries({ queryKey: ["listings"] });
      qc.removeQueries({ queryKey: ["listing", id] });
      setDeleting(null);
    },
  });

  if (query.isPending) return <div className="h-64 animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800" />;
  if (query.isError || !query.data) return <p className="text-zinc-500 dark:text-zinc-400">Couldn&apos;t load your listings.</p>;
  if (query.data.length === 0)
    return (
      <div className="rounded-2xl border border-zinc-200 p-8 dark:border-zinc-800">
        <House className="h-10 w-10 text-brand" strokeWidth={1.5} aria-hidden />
        <h2 className="mt-4 text-[22px] font-semibold">You don&apos;t have any listings yet</h2>
        <p className="mt-2 text-zinc-500 dark:text-zinc-400">Share your space and start earning.</p>
        <Link href="/host/listings/new" className="mt-6 inline-block rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white dark:bg-white dark:text-zinc-900">Create your first listing</Link>
      </div>
    );

  return (
    <>
      {/* phones (< 744px): cards */}
      <ul className="grid gap-6 sm:grid-cols-2 min-[744px]:hidden">
        {query.data.map((l) => (
          <li key={l.id} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <Link href={l.status === "published" ? `/rooms/${l.id}` : `/host/listings/${l.id}/edit`} className="block">
              <div className="relative aspect-[3/2] bg-zinc-100 dark:bg-zinc-800">
                {l.photos[0] && <Image src={l.photos[0].object_key} alt="" fill sizes="(max-width: 640px) 100vw, 50vw" className="object-cover" />}
                <span className="absolute left-3 top-3"><StatusBadge status={l.status} /></span>
              </div>
              <div className="p-4">
                <p className="line-clamp-2 font-semibold">{l.title}</p>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{l.city}, {l.state}</p>
                <p className="mt-1 text-sm">
                  <span className="font-semibold">{formatMoney(l.price_per_night)}</span> night
                  {l.rating_avg ? <span className="text-zinc-500 dark:text-zinc-400"> · ★ {l.rating_avg.toFixed(2)} ({l.review_count})</span> : null}
                </p>
              </div>
            </Link>
            <div className="flex border-t border-zinc-200 text-sm dark:border-zinc-800">
              <Link href={`/host/listings/${l.id}/edit`} className="flex-1 py-3 text-center font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800">Edit</Link>
              <button onClick={() => setDeleting(l)} className="flex-1 border-l border-zinc-200 py-3 font-semibold text-red-700 hover:bg-red-50 dark:border-zinc-800 dark:text-red-400 dark:hover:bg-red-950/50">Delete</button>
            </div>
          </li>
        ))}
      </ul>
      {/* tablets and up: table */}
      <div className="hidden overflow-x-auto min-[744px]:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <tr>
              <th className={th}>Listing</th>
              <th className={th}>Status</th>
              <th className={`${th} hidden lg:table-cell`}>Location</th>
              <th className={th}>Price / night</th>
              <th className={`${th} hidden lg:table-cell`}>Rating</th>
              <th className="py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {query.data.map((l) => (
              <tr key={l.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900">
                <td className="py-3 pr-4">
                  <Link href={l.status === "published" ? `/rooms/${l.id}` : `/host/listings/${l.id}/edit`} className="flex items-center gap-4">
                    <span className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
                      {l.photos[0] && <Image src={l.photos[0].object_key} alt="" fill sizes="80px" className="object-cover" />}
                    </span>
                    <span className="line-clamp-2 font-medium">{l.title}</span>
                  </Link>
                </td>
                <td className="py-3 pr-4"><StatusBadge status={l.status} /></td>
                <td className="hidden py-3 pr-4 lg:table-cell">{l.city}, {l.state}</td>
                <td className="py-3 pr-4">{formatMoney(l.price_per_night)}</td>
                <td className="hidden py-3 pr-4 lg:table-cell">{l.rating_avg ? `★ ${l.rating_avg.toFixed(2)} (${l.review_count})` : "—"}</td>
                <td className="whitespace-nowrap py-3 text-right">
                  <Link href={`/host/listings/${l.id}/edit`} className={rowLink}>Edit</Link>
                  <button onClick={() => setDeleting(l)} className={dangerLink}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ConfirmDialog
        open={!!deleting}
        title="Delete listing"
        message={deleting && <>Delete <strong>{deleting.title}</strong>? It disappears from search; existing reservations are kept.</>}
        confirmLabel="Delete"
        busy={del.isPending}
        error={del.error ? (del.error as Error).message : null}
        onClose={() => { setDeleting(null); del.reset(); }}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </>
  );
}

function Reservations({ query }: { query: { data?: Booking[]; isPending: boolean; isError: boolean } }) {
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const cancel = useCancelBooking();
  if (query.isPending) return <div className="h-64 animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800" />;
  if (query.isError || !query.data) return <p className="text-zinc-500 dark:text-zinc-400">Couldn&apos;t load reservations.</p>;
  if (query.data.length === 0) return <p className="py-12 text-zinc-500 dark:text-zinc-400">No reservations yet.</p>;
  const isUpcoming = (b: Booking) => b.status === "confirmed" && fromISODate(b.check_in) > today();
  return (
    <>
      {/* phones: cards */}
      <ul className="space-y-4 min-[744px]:hidden">
        {query.data.map((b) => (
          <li key={b.id} className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{b.guest_name}</p>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{formatStay(b.check_in, b.check_out)} · {b.guests} guest{b.guests === 1 ? "" : "s"}</p>
              </div>
              <StatusBadge status={b.status} />
            </div>
            <Link href={`/trips/${b.id}`} className="mt-3 block truncate text-sm underline">{b.listing.title}</Link>
            <div className="mt-3 flex items-center justify-between border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">
              <span><span className="font-semibold">{formatMoney(b.total)}</span> total</span>
              {isUpcoming(b) && (
                <button onClick={() => setCancelling(b)} className="font-semibold text-red-700 underline dark:text-red-400">Cancel</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto min-[744px]:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <tr>
              <th className={th}>Status</th>
              <th className={th}>Guest</th>
              <th className={th}>Dates</th>
              <th className={`${th} hidden lg:table-cell`}>Listing</th>
              <th className={`${th} hidden lg:table-cell`}>Guests</th>
              <th className={th}>Payout total</th>
              <th className="py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {query.data.map((b) => {
              const upcoming = isUpcoming(b);
              return (
                <tr key={b.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900">
                  <td className="py-3 pr-4"><StatusBadge status={b.status} /></td>
                  <td className="py-3 pr-4 font-medium">{b.guest_name}</td>
                  <td className="py-3 pr-4">{formatStay(b.check_in, b.check_out)}</td>
                  <td className="hidden max-w-[260px] truncate py-3 pr-4 lg:table-cell"><Link href={`/trips/${b.id}`} className="hover:underline">{b.listing.title}</Link></td>
                  <td className="hidden py-3 pr-4 lg:table-cell">{b.guests}</td>
                  <td className="py-3 pr-4">{formatMoney(b.total)}</td>
                  <td className="py-3 text-right">
                    {upcoming && (
                      <button onClick={() => setCancelling(b)} className={dangerLink}>Cancel</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ConfirmDialog
        open={!!cancelling}
        title="Cancel reservation"
        message={cancelling && <>Cancel {cancelling.guest_name}&apos;s stay ({formatStay(cancelling.check_in, cancelling.check_out)})? The guest gets a full refund.</>}
        confirmLabel="Cancel reservation"
        busy={cancel.isPending}
        error={cancel.error ? (cancel.error as Error).message : null}
        onClose={() => { setCancelling(null); cancel.reset(); }}
        onConfirm={() => cancelling && cancel.mutate(cancelling.id, { onSuccess: () => setCancelling(null) })}
      />
    </>
  );
}
