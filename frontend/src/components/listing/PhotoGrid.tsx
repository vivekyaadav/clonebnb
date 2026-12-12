"use client";

import { Grip } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { Modal } from "@/components/ui/Modal";
import type { Photo } from "@/lib/api";

/** Airbnb-style 1 + 4 grid (one large photo, four small); "Show all photos" opens a scrollable modal. */
export function PhotoGrid({ photos, title }: { photos: Photo[]; title: string }) {
  const [open, setOpen] = useState(false);
  const [hero, ...rest] = photos;
  const small = rest.slice(0, 4);

  return (
    <>
      <div className="relative">
        <div className="grid h-[300px] grid-cols-1 gap-2 overflow-hidden rounded-xl md:h-[420px] md:grid-cols-4 md:grid-rows-2">
          <button
            onClick={() => setOpen(true)}
            className="relative md:col-span-2 md:row-span-2"
            aria-label="Show all photos"
          >
            <Image src={hero.object_key} alt={title} fill priority sizes="(max-width: 768px) 100vw, 560px" className="object-cover hover:brightness-90" />
          </button>
          {small.map((p, i) => (
            <button key={p.id} onClick={() => setOpen(true)} className="relative hidden md:block" aria-label={`Photo ${i + 2}`}>
              <Image src={p.object_key} alt={`${title} — photo ${i + 2}`} fill sizes="280px" className="object-cover hover:brightness-90" />
            </button>
          ))}
        </div>
        <button
          onClick={() => setOpen(true)}
          className="absolute bottom-4 right-4 flex items-center gap-2 rounded-lg border border-zinc-900 bg-white px-4 py-1.5 text-sm font-semibold hover:bg-zinc-100"
        >
          <Grip size={16} /> Show all photos
        </button>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} size="full" title={`${photos.length} photos`}>
        <div className="mx-auto grid max-w-3xl grid-cols-2 gap-2 p-4 md:p-8">
          {photos.map((p, i) => (
            <div
              key={p.id}
              className={`relative ${i % 3 === 0 ? "col-span-2" : ""}`}
              style={{ aspectRatio: `${p.width} / ${p.height}` }}
            >
              <Image src={p.object_key} alt={`${title} — photo ${i + 1}`} fill sizes="(max-width: 768px) 100vw, 768px" className="object-cover" />
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
}
