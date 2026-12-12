"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import type { Photo } from "@/lib/api";

/** Card image carousel: arrows on hover, dots, slide via translateX. Only the current
 *  and next photos are mounted so a grid of 24 cards doesn't load 144 images. */
export function PhotoCarousel({ photos, alt, priority }: { photos: Photo[]; alt: string; priority?: boolean }) {
  const [index, setIndex] = useState(0);
  const go = (e: React.MouseEvent, delta: number) => {
    e.preventDefault(); // the card is a link
    e.stopPropagation();
    setIndex((i) => Math.min(photos.length - 1, Math.max(0, i + delta)));
  };

  return (
    <div className="group/carousel relative aspect-[20/19] overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
      <div className="flex h-full transition-transform duration-300 ease-out" style={{ transform: `translateX(-${index * 100}%)` }}>
        {photos.map((p, i) => (
          <div key={p.id} className="relative h-full w-full shrink-0">
            {Math.abs(i - index) <= 1 && (
              <Image
                src={p.object_key}
                alt={`${alt} — photo ${i + 1}`}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1440px) 25vw, 20vw"
                className="object-cover"
                priority={priority && i === 0}
              />
            )}
          </div>
        ))}
      </div>
      {index > 0 && (
        <button
          onClick={(e) => go(e, -1)}
          aria-label="Previous photo"
          className="absolute left-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-zinc-900 shadow hover:scale-105 hover:bg-white group-hover/carousel:block"
        >
          <ChevronLeft size={14} strokeWidth={3} />
        </button>
      )}
      {index < photos.length - 1 && (
        <button
          onClick={(e) => go(e, 1)}
          aria-label="Next photo"
          className="absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-zinc-900 shadow hover:scale-105 hover:bg-white group-hover/carousel:block"
        >
          <ChevronRight size={14} strokeWidth={3} />
        </button>
      )}
      <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1">
        {photos.slice(0, 5).map((p, i) => (
          <span
            key={p.id}
            className={`h-1.5 w-1.5 rounded-full ${i === Math.min(index, 4) ? "bg-white" : "bg-white/60"}`}
          />
        ))}
      </div>
    </div>
  );
}
