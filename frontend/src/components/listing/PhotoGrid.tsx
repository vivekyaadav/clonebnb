"use client";

import { ChevronLeft, Grip, Share } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Modal } from "@/components/ui/Modal";
import { HeartButton } from "@/components/wishlists/HeartButton";
import type { Photo } from "@/lib/api";

type Props = { photos: Photo[]; title: string; listingId: string };

/**
 * Listing photos, Airbnb-style:
 * - mobile (< md): full-bleed swipeable carousel (CSS scroll-snap) with a "1 / 5"
 *   counter and floating back / share / save buttons;
 * - md+: 1 + 4 grid (one large photo, four small) with rounded outer corners.
 * Any photo or "Show all photos" opens a scrollable modal with every photo.
 */
export function PhotoGrid({ photos, title, listingId }: Props) {
  const [open, setOpen] = useState(false);
  const [hero, ...rest] = photos;
  const small = rest.slice(0, 4);

  return (
    <>
      <MobileCarousel photos={photos} title={title} listingId={listingId} onOpen={() => setOpen(true)} />

      <div className="relative hidden md:block">
        <div className="grid h-[340px] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-xl lg:h-[420px]">
          <button onClick={() => setOpen(true)} className="relative col-span-2 row-span-2" aria-label="Show all photos">
            <Image src={hero.object_key} alt={title} fill priority sizes="(max-width: 1120px) 50vw, 560px" className="object-cover transition hover:brightness-90" />
          </button>
          {small.map((p, i) => (
            <button key={p.id} onClick={() => setOpen(true)} className="relative" aria-label={`Photo ${i + 2}`}>
              <Image src={p.object_key} alt={`${title} — photo ${i + 2}`} fill sizes="(max-width: 1120px) 25vw, 280px" className="object-cover transition hover:brightness-90" />
            </button>
          ))}
        </div>
        <button
          onClick={() => setOpen(true)}
          className="absolute bottom-6 right-6 flex items-center gap-2 rounded-lg border border-zinc-900 bg-white px-4 py-1.5 text-sm font-semibold text-zinc-900 hover:bg-zinc-100"
        >
          <Grip size={16} /> Show all photos
        </button>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} size="full" title={`${photos.length} photos`}>
        <div className="mx-auto grid max-w-3xl grid-cols-2 gap-2 p-4 md:p-8">
          {photos.map((p, i) => (
            <div key={p.id} className={`relative ${i % 3 === 0 ? "col-span-2" : ""}`} style={{ aspectRatio: `${p.width} / ${p.height}` }}>
              <Image src={p.object_key} alt={`${title} — photo ${i + 1}`} fill sizes="(max-width: 768px) 100vw, 768px" className="object-cover" />
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
}

function MobileCarousel({ photos, title, listingId, onOpen }: Props & { onOpen: () => void }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const round = "flex h-8 w-8 items-center justify-center rounded-full bg-white text-zinc-900 shadow-md";

  const share = async () => {
    const url = window.location.href;
    if (navigator.share) await navigator.share({ title, url }).catch(() => {});
    else await navigator.clipboard?.writeText(url).catch(() => {});
  };

  return (
    <div className="relative -mx-6 md:hidden">
      <div
        className="no-scrollbar flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto"
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {photos.map((p, i) => (
          <button key={p.id} onClick={onOpen} className="relative h-full w-full shrink-0 snap-center" aria-label={`Photo ${i + 1} of ${photos.length}`}>
            <Image src={p.object_key} alt={`${title} — photo ${i + 1}`} fill priority={i === 0} sizes="100vw" className="object-cover" />
          </button>
        ))}
      </div>
      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
        <button onClick={() => router.back()} className={round} aria-label="Back">
          <ChevronLeft size={18} />
        </button>
        <div className="flex gap-3">
          <button onClick={share} className={round} aria-label="Share">
            <Share size={15} />
          </button>
          <HeartButton listingId={listingId} photoKey={photos[0]?.object_key} variant="round" />
        </div>
      </div>
      <span className="absolute bottom-10 right-4 rounded-md bg-black/60 px-2.5 py-0.5 text-xs font-semibold text-white">
        {index + 1} / {photos.length}
      </span>
    </div>
  );
}
