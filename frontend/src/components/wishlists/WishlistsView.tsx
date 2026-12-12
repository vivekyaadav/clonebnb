"use client";

import { Heart } from "lucide-react";
import Link from "next/link";

import { LoginPrompt } from "@/components/trips/LoginPrompt";
import { pageFrame, pageTitle } from "@/components/trips/TripsView";
import { useMe } from "@/lib/auth";
import { plural } from "@/lib/format";

import { WishlistCover } from "./SaveToWishlistModal";
import { useWishlists } from "./useWishlists";

export function WishlistsView() {
  const me = useMe();
  const lists = useWishlists();
  return (
    <div className={pageFrame}>
      <h1 className={`mb-6 md:mb-8 ${pageTitle}`}>Wishlists</h1>
      {me.isPending ? null : !me.data ? (
        <LoginPrompt title="Log in to view your wishlists" text="You can create, view, or edit wishlists once you've logged in." />
      ) : lists.isPending ? (
        <div className="grid grid-cols-1 gap-x-6 gap-y-8 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {[0, 1, 2].map((i) => <div key={i} className="aspect-square animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800" />)}
        </div>
      ) : lists.isError ? (
        <p className="text-zinc-500 dark:text-zinc-400">Couldn&apos;t load your wishlists. Please refresh.</p>
      ) : lists.data.length === 0 ? (
        <div className="max-w-md">
          <Heart className="h-10 w-10 text-brand" strokeWidth={1.5} aria-hidden />
          <h2 className="mt-4 text-[22px] font-semibold">Create your first wishlist</h2>
          <p className="mt-2 text-zinc-500 dark:text-zinc-400">As you search, tap the heart icon to save your favourite places to stay to a wishlist.</p>
          <Link href="/" className="mt-6 inline-block rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white hover:bg-black dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200">
            Start searching
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-8 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {lists.data.map((w) => (
            <li key={w.id}>
              <Link href={`/wishlists/${w.id}`} className="group block">
                <WishlistCover photoKey={w.cover_photo_key} name={w.name} sizes="(max-width: 480px) 100vw, (max-width: 768px) 50vw, 25vw" />
                <p className="mt-3 truncate font-semibold">{w.name}</p>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{plural(w.count, "saved")}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
