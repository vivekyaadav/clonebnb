"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { LoginPrompt } from "@/components/trips/LoginPrompt";
import { useCancelBooking } from "@/components/trips/useCancelBooking";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { api, type Booking, type ListingDetail } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { formatStay, fromISODate, today } from "@/lib/dates";
import { formatMoney } from "@/lib/format";

type Tab = "listings" | "reservations";

export function HostDashboard() {
  const me = useMe();
  const isHost = !!me.data?.is_host;
  const [tab, setTab] = useState<Tab>("listings");
  const listings = useQuery({ queryKey: ["host-listings"], queryFn: api.hostListings, enabled: isHost });
  const bookings = useQuery({ queryKey: ["host-bookings"], queryFn: () => api.hostBookings(), enabled: isHost });

  return (
    <div className="px-6 pb-16 pt-10 md:px-10 xl:px-20">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] font-semibold">{me.data ? `Welcome back, ${me.data.name.split(" ")[0]}` : "Host dashboard"}</h1>
        {isHost && (
          <Link href="/host/listings/new" className="flex items-center gap-2 rounded-lg bg-zinc-900 px-5 py-3 font-semibold text-white hover:bg-black">
            <Plus size={18} /> Create listing
          </Link>
        )}
      </div>
      {me.isPending ? null : !me.data ? (
        <LoginPrompt title="Log in as a host" text="Pick one of the demo hosts to manage listings and reservations." />
      ) : !isHost ? (
        <div className="py-16">
          <h2 className="text-[22px] font-semibold">You&apos;re logged in as a guest</h2>
          <p className="mt-2 text-zinc-500">Switch to a demo host account from the user menu to manage listings.</p>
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
          <div className="mt-8">{tab === "listings" ? <ListingsTable query={listings} /> : <Reservations query={bookings} />}</div>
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

  if (query.isPending) return <div className="h-64 animate-pulse rounded-xl bg-zinc-100" />;
  if (query.isError || !query.data) return <p className="text-zinc-500">Couldn&apos;t load your listings.</p>;
  if (query.data.length === 0)
    return (
      <div className="py-12">
        <h2 className="text-[22px] font-semibold">You don&apos;t have any listings yet</h2>
        <Link href="/host/listings/new" className="mt-4 inline-block font-semibold underline">Create your first listing</Link>
      </div>
    );

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-zinc-200 text-zinc-500">
            <tr>
              <th className="py-3 font-medium">Listing</th>
              <th className="py-3 font-medium">Status</th>
              <th className="py-3 font-medium">Location</th>
              <th className="py-3 font-medium">Price / night</th>
              <th className="py-3 font-medium">Rating</th>
              <th className="py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {query.data.map((l) => (
              <tr key={l.id} className="hover:bg-zinc-50">
                <td className="py-3 pr-4">
                  <Link href={l.status === "published" ? `/rooms/${l.id}` : `/host/listings/${l.id}/edit`} className="flex items-center gap-4">
                    <span className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-zinc-100">
                      {l.photos[0] && <Image src={l.photos[0].object_key} alt="" fill sizes="80px" className="object-cover" />}
                    </span>
                    <span className="line-clamp-2 font-medium">{l.title}</span>
                  </Link>
                </td>
                <td className="py-3 pr-4"><StatusBadge status={l.status} /></td>
                <td className="py-3 pr-4">{l.city}, {l.state}</td>
                <td className="py-3 pr-4">{formatMoney(l.price_per_night)}</td>
                <td className="py-3 pr-4">{l.rating_avg ? `★ ${l.rating_avg.toFixed(2)} (${l.review_count})` : "—"}</td>
                <td className="whitespace-nowrap py-3 text-right">
                  <Link href={`/host/listings/${l.id}/edit`} className="rounded-lg px-3 py-2 font-semibold underline hover:bg-zinc-100">Edit</Link>
                  <button onClick={() => setDeleting(l)} className="rounded-lg px-3 py-2 font-semibold text-red-700 underline hover:bg-red-50">Delete</button>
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
  if (query.isPending) return <div className="h-64 animate-pulse rounded-xl bg-zinc-100" />;
  if (query.isError || !query.data) return <p className="text-zinc-500">Couldn&apos;t load reservations.</p>;
  if (query.data.length === 0) return <p className="py-12 text-zinc-500">No reservations yet.</p>;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-zinc-200 text-zinc-500">
            <tr>
              <th className="py-3 font-medium">Status</th>
              <th className="py-3 font-medium">Guest</th>
              <th className="py-3 font-medium">Dates</th>
              <th className="py-3 font-medium">Listing</th>
              <th className="py-3 font-medium">Guests</th>
              <th className="py-3 font-medium">Payout total</th>
              <th className="py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {query.data.map((b) => {
              const upcoming = b.status === "confirmed" && fromISODate(b.check_in) > today();
              return (
                <tr key={b.id} className="hover:bg-zinc-50">
                  <td className="py-3 pr-4"><StatusBadge status={b.status} /></td>
                  <td className="py-3 pr-4 font-medium">{b.guest_name}</td>
                  <td className="py-3 pr-4">{formatStay(b.check_in, b.check_out)}</td>
                  <td className="max-w-[260px] truncate py-3 pr-4"><Link href={`/trips/${b.id}`} className="hover:underline">{b.listing.title}</Link></td>
                  <td className="py-3 pr-4">{b.guests}</td>
                  <td className="py-3 pr-4">{formatMoney(b.total)}</td>
                  <td className="py-3 text-right">
                    {upcoming && (
                      <button onClick={() => setCancelling(b)} className="rounded-lg px-3 py-2 font-semibold text-red-700 underline hover:bg-red-50">Cancel</button>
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
