"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { useToast } from "@/components/notifications/Toaster";
import { useMe } from "@/lib/auth";
import { social, type Wishlist } from "@/lib/social-api";

export const WISHLISTS_KEY = ["wishlists"] as const;

/** The user's wishlists plus a Set of every saved listing id (drives the hearts). */
export function useWishlists() {
  const me = useMe();
  const q = useQuery({ queryKey: WISHLISTS_KEY, queryFn: social.wishlists, enabled: !!me.data });
  const saved = useMemo(() => new Set(q.data?.flatMap((w) => w.listing_ids) ?? []), [q.data]);
  return { ...q, loggedIn: !!me.data, saved };
}

/** Optimistically rewrite the cached wishlists; returns a rollback snapshot. */
function useOptimistic() {
  const qc = useQueryClient();
  return async (update: (lists: Wishlist[]) => Wishlist[]) => {
    await qc.cancelQueries({ queryKey: WISHLISTS_KEY });
    const previous = qc.getQueryData<Wishlist[]>(WISHLISTS_KEY);
    if (previous) qc.setQueryData<Wishlist[]>(WISHLISTS_KEY, update(previous));
    return { previous };
  };
}

function withItem(w: Wishlist, listingId: string, photoKey?: string | null): Wishlist {
  if (w.listing_ids.includes(listingId)) return w;
  return { ...w, listing_ids: [...w.listing_ids, listingId], count: w.count + 1, cover_photo_key: w.cover_photo_key ?? photoKey ?? null };
}

function withoutItem(w: Wishlist, listingId: string): Wishlist {
  if (!w.listing_ids.includes(listingId)) return w;
  return { ...w, listing_ids: w.listing_ids.filter((id) => id !== listingId), count: Math.max(0, w.count - 1) };
}

/** Add to / remove from wishlists with optimistic cache updates, toasts and rollback. */
export function useWishlistMutations() {
  const qc = useQueryClient();
  const toast = useToast();
  const optimistic = useOptimistic();
  const settle = () => {
    qc.invalidateQueries({ queryKey: WISHLISTS_KEY });
    qc.invalidateQueries({ queryKey: ["wishlist"] });
  };
  const rollback = (_e: unknown, _v: unknown, ctx?: { previous?: Wishlist[] }) => {
    if (ctx?.previous) qc.setQueryData(WISHLISTS_KEY, ctx.previous);
    toast.show({ title: "Something went wrong", body: "Your wishlist wasn't updated. Please try again." });
  };

  const add = useMutation({
    mutationFn: (v: { wishlist: Wishlist; listingId: string; photoKey?: string | null }) =>
      social.addItem(v.wishlist.id, v.listingId),
    onMutate: (v) =>
      optimistic((lists) => lists.map((w) => (w.id === v.wishlist.id ? withItem(w, v.listingId, v.photoKey) : w))),
    onSuccess: (_d, v) => toast.show({ title: `Saved to ${v.wishlist.name}`, href: `/wishlists/${v.wishlist.id}` }),
    onError: rollback,
    onSettled: settle,
  });

  const create = useMutation({
    mutationFn: (v: { name: string; listingId?: string }) => social.createWishlist(v.name, v.listingId),
    onSuccess: (w) =>
      toast.show({ title: w.count ? `Saved to ${w.name}` : `Created ${w.name}`, href: `/wishlists/${w.id}` }),
    onError: () => toast.show({ title: "Couldn't create the wishlist", body: "Please try again." }),
    onSettled: settle,
  });

  /** Un-save: remove the listing from every wishlist that contains it. The caller passes
   *  those lists (read before onMutate's optimistic update, which runs first). */
  const removeEverywhere = useMutation({
    mutationFn: (v: { listingId: string; from: Wishlist[] }) =>
      Promise.all(v.from.map((w) => social.removeItem(w.id, v.listingId))),
    onMutate: (v) => optimistic((ls) => ls.map((w) => withoutItem(w, v.listingId))),
    onSuccess: (_d, v) =>
      toast.show({ title: v.from.length === 1 ? `Removed from ${v.from[0].name}` : "Removed from wishlists" }),
    onError: rollback,
    onSettled: settle,
  });

  return { add, create, removeEverywhere };
}
