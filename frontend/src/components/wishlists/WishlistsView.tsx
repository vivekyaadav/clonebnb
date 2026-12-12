"use client";

import Link from "next/link";

import { LoginPrompt } from "@/components/trips/LoginPrompt";
import { useMe } from "@/lib/auth";
import { plural } from "@/lib/format";

import { WishlistCover } from "./SaveToWishlistModal";
import { useWishlists } from "./useWishlists";

export function WishlistsView() {
  const me = useMe();
  const lists = useWishlists();
  return (
    <div className="px-6 pb-16 pt-10 md:px-10 xl:px-20">
      <h1 className="mb-8 text-[32px] font-semibold">Wishlists</h1>
      {me.isPending ? null : !me.data ? (
        <LoginPrompt title="Log in to view your wishlists" text="You can create, view, or edit wishlists once you've logged in." />
      ) : lists.isPending ? (
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3 xl:grid-cols-5">
          {[0, 1, 2].map((i) => <div key={i} className="aspect-square animate-pulse rounded-xl bg-zinc-100" />)}
        </div>
      ) : lists.isError ? (
        <p className="text-zinc-500">Couldn&apos;t load your wishlists. Please refresh.</p>
      ) : lists.data.length === 0 ? (
        <div className="max-w-md">
          <h2 className="text-[22px] font-semibold">Create your first wishlist</h2>
          <p className="mt-2 text-zinc-500">As you search, tap the heart icon to save your favourite places to stay to a wishlist.</p>
          <Link href="/" className="mt-6 inline-block rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white hover:bg-black">
            Start exploring
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3 xl:grid-cols-5">
          {lists.data.map((w) => (
            <li key={w.id}>
              <Link href={`/wishlists/${w.id}`} className="group block">
                <WishlistCover photoKey={w.cover_photo_key} name={w.name} sizes="(max-width: 768px) 50vw, 20vw" />
                <p className="mt-3 truncate font-semibold">{w.name}</p>
                <p className="text-sm text-zinc-500">{plural(w.count, "saved")}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
