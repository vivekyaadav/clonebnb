"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";

import type { Photo } from "@/lib/api";

const MAX_DOTS = 5;

/**
 * Card image carousel. The track is a native horizontal scroller with scroll-snap,
 * so it swipes on touch screens and with a trackpad's two-finger swipe; the hover
 * arrows just scroll it by one photo. `overscroll-x-contain` stops a swipe at the
 * last photo from scrolling a surrounding row or navigating back in the browser.
 *
 * Only photos up to one past the furthest one reached are mounted, so a grid of
 * cards doesn't download every photo up front.
 */
export function PhotoCarousel({
  photos,
  alt,
  priority,
  sizes = "(max-width: 550px) 100vw, (max-width: 950px) 50vw, (max-width: 1640px) 25vw, 20vw",
  rounded = "rounded-xl",
  aspect = "aspect-[20/19]",
  dotsOnHover = false,
}: {
  photos: Photo[];
  alt: string;
  priority?: boolean;
  sizes?: string;
  rounded?: string;
  aspect?: string;
  /** Hide the dots until the pointer is over the photo (devices with hover only). */
  dotsOnHover?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [reached, setReached] = useState(0);

  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    setIndex(i);
    setReached((r) => Math.max(r, i));
  };
  const go = (e: React.MouseEvent, delta: number) => {
    e.preventDefault(); // the card is a link
    e.stopPropagation();
    const el = track.current;
    if (!el) return;
    setReached((r) => Math.max(r, index + delta)); // mount the target before it slides in
    el.scrollTo({ left: (index + delta) * el.clientWidth, behavior: "smooth" });
  };

  // Airbnb-style dots: at most 5, the window slides along with the current photo.
  const first = Math.min(Math.max(0, index - 2), Math.max(0, photos.length - MAX_DOTS));
  const dots = photos.slice(first, first + MAX_DOTS);

  return (
    <div className={`group/carousel relative ${aspect} overflow-hidden ${rounded} bg-zinc-100 dark:bg-zinc-800`}>
      <div
        ref={track}
        onScroll={onScroll}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {photos.map((p, i) => (
          <div key={p.id} className="relative h-full w-full shrink-0 snap-start snap-always">
            {i <= reached + 1 && (
              <Image
                src={p.object_key}
                alt={`${alt} — photo ${i + 1}`}
                fill
                sizes={sizes}
                draggable={false}
                className="object-cover"
                priority={priority && i === 0}
              />
            )}
          </div>
        ))}
      </div>
      {index > 0 && (
        <button
          type="button"
          onClick={(e) => go(e, -1)}
          aria-label="Previous photo"
          className="absolute left-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-zinc-900 shadow hover:scale-105 hover:bg-white [@media(hover:hover)]:group-hover/carousel:block"
        >
          <ChevronLeft size={14} strokeWidth={3} />
        </button>
      )}
      {index < photos.length - 1 && (
        <button
          type="button"
          onClick={(e) => go(e, 1)}
          aria-label="Next photo"
          className="absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-zinc-900 shadow hover:scale-105 hover:bg-white [@media(hover:hover)]:group-hover/carousel:block"
        >
          <ChevronRight size={14} strokeWidth={3} />
        </button>
      )}
      {photos.length > 1 && (
        <div className={`pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 transition-opacity ${dotsOnHover ? "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/carousel:opacity-100" : ""}`}>
          {dots.map((p, k) => {
            const i = first + k;
            const edge = (k === 0 && first > 0) || (k === dots.length - 1 && first + MAX_DOTS < photos.length);
            return (
              <span
                key={p.id}
                className={`rounded-full transition-all ${edge ? "h-1 w-1" : "h-1.5 w-1.5"} ${i === index ? "bg-white" : "bg-white/60"}`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
