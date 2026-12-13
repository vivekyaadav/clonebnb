"use client";

import { Heart } from "lucide-react";
import { useState } from "react";

import { DemoLoginModal } from "@/components/layout/DemoLoginModal";

import { SaveToWishlistModal } from "./SaveToWishlistModal";
import { useWishlistMutations, useWishlists } from "./useWishlists";

/**
 * Wishlist toggle. `variant="card"`: heart overlaid on a listing photo;
 * `variant="text"`: the "Save" / "Saved" button in a listing page header.
 * Logged out -> demo login; not saved -> pick a wishlist; saved -> remove everywhere.
 */
export function HeartButton({
  listingId,
  photoKey,
  variant = "card",
}: {
  listingId: string;
  photoKey?: string | null;
  variant?: "card" | "text" | "round";
}) {
  const lists = useWishlists();
  const { removeEverywhere } = useWishlistMutations();
  const [picking, setPicking] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const saved = lists.saved.has(listingId);

  const onClick = (e: React.MouseEvent) => {
    // The card heart sits inside the card's <Link>: don't navigate.
    e.preventDefault();
    e.stopPropagation();
    if (!lists.loggedIn) return setLoginOpen(true);
    if (saved) {
      const from = (lists.data ?? []).filter((w) => w.listing_ids.includes(listingId));
      removeEverywhere.mutate({ listingId, from });
    } else setPicking(true);
  };

  return (
    <>
      {variant === "card" ? (
        <button
          onClick={onClick}
          aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
          aria-pressed={saved}
          className="rounded-full p-1 transition-transform hover:scale-110 active:scale-95"
        >
          <Heart
            size={24}
            strokeWidth={2}
            className={saved ? "fill-brand stroke-white" : "fill-black/50 stroke-white"}
          />
        </button>
      ) : variant === "round" ? (
        <button
          onClick={onClick}
          aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
          aria-pressed={saved}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-zinc-900 shadow-md active:scale-95"
        >
          <Heart size={15} strokeWidth={2.2} className={saved ? "fill-brand stroke-brand" : ""} />
        </button>
      ) : (
        <button
          onClick={onClick}
          aria-pressed={saved}
          className="flex items-center gap-2 rounded-lg px-3 py-2 underline hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <Heart size={16} className={saved ? "fill-brand stroke-brand" : ""} />
          {saved ? "Saved" : "Save"}
        </button>
      )}
      {/* Modals render into a portal, but React events still bubble through the component
          tree: stop propagation so clicks inside never reach the card's <Link> (only stop it;
          preventDefault would also cancel form submits inside the modal). */}
      <span onClick={(e) => e.stopPropagation()} className="contents">
        <SaveToWishlistModal open={picking} onClose={() => setPicking(false)} listingId={listingId} photoKey={photoKey} />
        <DemoLoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
      </span>
    </>
  );
}
