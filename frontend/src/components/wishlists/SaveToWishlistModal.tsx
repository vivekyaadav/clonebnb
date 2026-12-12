"use client";

import { Heart } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { Modal } from "@/components/ui/Modal";
import type { Wishlist } from "@/lib/social-api";

import { useWishlistMutations, useWishlists } from "./useWishlists";

const MAX_NAME = 50;

/** Airbnb-style "Save to wishlist": pick an existing list or create a new one. */
export function SaveToWishlistModal({
  open,
  onClose,
  listingId,
  photoKey,
}: {
  open: boolean;
  onClose: () => void;
  listingId: string;
  photoKey?: string | null;
}) {
  const lists = useWishlists();
  const { add, create } = useWishlistMutations();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");

  const close = () => {
    setCreating(false);
    setName("");
    onClose();
  };
  const pick = (w: Wishlist) => {
    add.mutate({ wishlist: w, listingId, photoKey });
    close();
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    create.mutate({ name: trimmed, listingId }, { onSuccess: close });
  };

  const showCreate = creating || (lists.data && lists.data.length === 0);

  return (
    <Modal open={open} onClose={close} title={showCreate ? "Create wishlist" : "Save to wishlist"}>
      {showCreate ? (
        <form onSubmit={submit} className="p-6">
          <label className="block rounded-lg border border-zinc-400 px-3 py-2 focus-within:border-zinc-900 focus-within:ring-1 focus-within:ring-zinc-900 dark:border-zinc-600 dark:focus-within:border-zinc-100 dark:focus-within:ring-zinc-100">
            <span className="block text-xs text-zinc-500 dark:text-zinc-400">Name</span>
            <input
              autoFocus
              value={name}
              maxLength={MAX_NAME}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-transparent outline-none"
            />
          </label>
          <p className="mt-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            {name.length}/{MAX_NAME} characters
          </p>
          {create.isError && <p className="mt-3 text-sm text-red-600 dark:text-red-400">Couldn&apos;t create the wishlist. Try again.</p>}
          <div className="mt-6 flex items-center justify-between border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => (lists.data?.length ? setCreating(false) : close())}
              className="rounded-lg px-3 py-2 font-semibold underline hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim() || create.isPending}
              className="rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white hover:bg-black disabled:bg-zinc-300 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 dark:disabled:bg-zinc-700"
            >
              {create.isPending ? "Creating…" : "Create"}
            </button>
          </div>
        </form>
      ) : (
        <div className="p-6">
          {lists.isPending ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-6">
              {[0, 1].map((i) => <div key={i} className="aspect-square animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-800" />)}
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-6">
              {lists.data?.map((w) => (
                <li key={w.id}>
                  <button onClick={() => pick(w)} className="group block w-full text-left">
                    <WishlistCover photoKey={w.cover_photo_key} name={w.name} />
                    <p className="mt-2 truncate font-semibold">{w.name}</p>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">{w.count} saved</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button
              onClick={() => setCreating(true)}
              className="w-full rounded-lg bg-zinc-900 py-3 font-semibold text-white hover:bg-black dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Create new wishlist
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function WishlistCover({ photoKey, name, sizes = "240px" }: { photoKey: string | null; name: string; sizes?: string }) {
  return (
    <div className="relative aspect-square overflow-hidden rounded-xl bg-zinc-100 shadow-[0_6px_16px_rgba(0,0,0,0.08)] dark:bg-zinc-800 dark:shadow-none">
      {photoKey ? (
        <Image src={photoKey} alt={name} fill sizes={sizes} className="object-cover transition-transform group-hover:scale-[1.02]" />
      ) : (
        <div className="flex h-full items-center justify-center text-zinc-300 dark:text-zinc-600">
          <Heart size={40} />
        </div>
      )}
    </div>
  );
}
