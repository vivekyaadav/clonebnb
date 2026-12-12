"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Ellipsis } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ListingCard } from "@/components/explore/ListingCard";
import { useToast } from "@/components/notifications/Toaster";
import { LoginPrompt } from "@/components/trips/LoginPrompt";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { ApiError } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { social } from "@/lib/social-api";

import { WISHLISTS_KEY } from "./useWishlists";

export function WishlistDetail({ id }: { id: string }) {
  const me = useMe();
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: ["wishlist", id], queryFn: () => social.wishlist(id), enabled: !!me.data });
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState("");

  const rename = useMutation({
    mutationFn: (n: string) => social.renameWishlist(id, n),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wishlist", id] });
      qc.invalidateQueries({ queryKey: WISHLISTS_KEY });
      setRenaming(false);
    },
  });
  const remove = useMutation({
    mutationFn: () => social.deleteWishlist(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: WISHLISTS_KEY });
      toast.show({ title: `Deleted ${list.data?.name ?? "wishlist"}` });
      router.push("/wishlists");
    },
  });

  if (me.isPending) return null;
  if (!me.data)
    return (
      <div className="px-6 pt-10 md:px-10 xl:px-20">
        <LoginPrompt title="Log in to view your wishlists" text="You can create, view, or edit wishlists once you've logged in." />
      </div>
    );
  if (list.isError) {
    const notFound = list.error instanceof ApiError && list.error.status === 404;
    return (
      <div className="py-32 text-center">
        <h1 className="text-2xl font-semibold">{notFound ? "Wishlist not found" : "Couldn't load this wishlist"}</h1>
        <Link href="/wishlists" className="mt-6 inline-block font-semibold underline">Back to wishlists</Link>
      </div>
    );
  }

  return (
    <div className="px-6 pb-16 pt-8 md:px-10 xl:px-20">
      <div className="mb-6 flex items-center justify-between">
        <Link href="/wishlists" aria-label="Back to wishlists" className="-ml-2 rounded-full p-2 hover:bg-zinc-100">
          <ChevronLeft size={20} />
        </Link>
        <div className="relative">
          <button onClick={() => setMenu((m) => !m)} aria-label="Wishlist settings" className="rounded-full p-2 hover:bg-zinc-100">
            <Ellipsis size={20} />
          </button>
          {menu && (
            <div className="absolute right-0 z-20 mt-2 w-44 overflow-hidden rounded-xl bg-white py-2 shadow-[0_2px_16px_rgba(0,0,0,0.12)]">
              <button
                className="block w-full px-4 py-3 text-left text-sm hover:bg-zinc-50"
                onClick={() => { setName(list.data?.name ?? ""); setRenaming(true); setMenu(false); }}
              >
                Rename
              </button>
              <button className="block w-full px-4 py-3 text-left text-sm hover:bg-zinc-50" onClick={() => { setDeleting(true); setMenu(false); }}>
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
      {list.isPending ? (
        <div className="h-9 w-64 animate-pulse rounded bg-zinc-100" />
      ) : (
        <>
          <h1 className="text-[32px] font-semibold">{list.data.name}</h1>
          {list.data.listings.length === 0 ? (
            <div className="mt-8 max-w-md">
              <h2 className="text-[22px] font-semibold">Nothing saved yet</h2>
              <p className="mt-2 text-zinc-500">When you find a place you like, tap the heart icon to save it here.</p>
              <Link href="/" className="mt-6 inline-block rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white hover:bg-black">
                Start exploring
              </Link>
            </div>
          ) : (
            <ul className="mt-8 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {list.data.listings.map((l) => (
                <li key={l.id}><ListingCard listing={l} /></li>
              ))}
            </ul>
          )}
        </>
      )}

      <Modal open={renaming} onClose={() => setRenaming(false)} title="Rename wishlist">
        <form
          className="p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) rename.mutate(name.trim());
          }}
        >
          <label className="block rounded-lg border border-zinc-400 px-3 py-2 focus-within:border-zinc-900">
            <span className="block text-xs text-zinc-500">Name</span>
            <input autoFocus value={name} maxLength={50} onChange={(e) => setName(e.target.value)} className="w-full bg-transparent outline-none" />
          </label>
          {rename.isError && <p className="mt-3 text-sm text-red-600">{(rename.error as Error).message}</p>}
          <div className="mt-6 flex justify-between border-t border-zinc-200 pt-4">
            <button type="button" onClick={() => setRenaming(false)} className="rounded-lg px-3 py-2 font-semibold underline hover:bg-zinc-100">Cancel</button>
            <button type="submit" disabled={!name.trim() || rename.isPending} className="rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white disabled:bg-zinc-300">
              Save
            </button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={deleting}
        title="Delete this wishlist?"
        message={<>&ldquo;{list.data?.name}&rdquo; will be permanently deleted.</>}
        confirmLabel="Delete"
        busy={remove.isPending}
        error={remove.error ? (remove.error as Error).message : null}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
