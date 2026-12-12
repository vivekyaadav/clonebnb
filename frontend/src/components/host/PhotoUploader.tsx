"use client";

import { ImagePlus, Star, X } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";

type Update = (fn: (photos: PhotoIn[]) => PhotoIn[]) => void;

import { api, uploadToPresignedUrl, type PhotoIn } from "@/lib/api";
import { randomId } from "@/lib/random-id";

const ACCEPT = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 15 * 1024 * 1024;

/** Natural pixel size, needed by the API so the photo grid can reserve the right aspect ratio. */
async function imageSize(file: File): Promise<{ width: number; height: number }> {
  const bmp = await createImageBitmap(file);
  const size = { width: bmp.width, height: bmp.height };
  bmp.close();
  return size;
}

type Pending = { id: string; name: string; progress: number; error?: string };

/**
 * Photo list editor. Upload flow per file:
 *   read width/height → POST /uploads/presign → PUT bytes straight to object storage
 *   (presigned URL, with the returned headers) → keep {object_key, width, height}.
 * The first photo is the cover.
 */
export function PhotoUploader({ photos, onChange }: { photos: PhotoIn[]; onChange: Update }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);

  const patch = (id: string, p: Partial<Pending>) => setPending((all) => all.map((x) => (x.id === id ? { ...x, ...p } : x)));

  async function upload(file: File) {
    const id = randomId();
    setPending((all) => [...all, { id, name: file.name, progress: 0 }]);
    try {
      if (!ACCEPT.includes(file.type)) throw new Error("Use a JPEG, PNG or WebP image");
      if (file.size > MAX_BYTES) throw new Error("Max 15 MB per photo");
      const size = await imageSize(file);
      const presign = await api.presign(file.type);
      await uploadToPresignedUrl(presign, file, (f) => patch(id, { progress: f }));
      // functional update: several uploads may finish in any order
      onChange((all) => [...all, { object_key: presign.object_key, ...size }]);
      setPending((all) => all.filter((x) => x.id !== id));
    } catch (e) {
      patch(id, { error: (e as Error).message });
    }
  }

  const remove = (i: number) => onChange((all) => all.filter((_, j) => j !== i));
  const makeCover = (i: number) => onChange((all) => [all[i], ...all.filter((_, j) => j !== i)]);

  return (
    <div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {photos.map((p, i) => (
          <div key={p.object_key} className={`group relative overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800 ${i === 0 ? "col-span-2 aspect-[3/2] sm:col-span-3 sm:aspect-[16/7]" : "aspect-[4/3]"}`}>
            <Image src={p.object_key} alt={`Photo ${i + 1}`} fill sizes={i === 0 ? "800px" : "300px"} className="object-cover" />
            {i === 0 && <span className="absolute left-3 top-3 rounded-full bg-white px-3 py-1 text-xs font-semibold text-zinc-900 shadow">Cover photo</span>}
            <div className="absolute right-2 top-2 flex gap-2">
              {i > 0 && (
                <button type="button" onClick={() => makeCover(i)} title="Make cover photo" className="rounded-full bg-white/90 p-1.5 text-zinc-900 shadow hover:bg-white">
                  <Star size={14} />
                </button>
              )}
              <button type="button" onClick={() => remove(i)} title="Remove photo" className="rounded-full bg-white/90 p-1.5 text-zinc-900 shadow hover:bg-white">
                <X size={14} />
              </button>
            </div>
          </div>
        ))}
        {pending.map((p) => (
          <div key={p.id} className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 p-3 text-center text-xs dark:border-zinc-600">
            <span className="w-full truncate">{p.name}</span>
            {p.error ? (
              <>
                <span className="text-red-600 dark:text-red-400">{p.error}</span>
                <button type="button" className="underline" onClick={() => setPending((all) => all.filter((x) => x.id !== p.id))}>Dismiss</button>
              </>
            ) : (
              <span className="h-1.5 w-full overflow-hidden rounded bg-zinc-200 dark:bg-zinc-700">
                <span className="block h-full bg-zinc-900 transition-[width] dark:bg-zinc-100" style={{ width: `${Math.round(p.progress * 100)}%` }} />
              </span>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-400 text-sm font-semibold hover:border-zinc-900 hover:bg-zinc-50 dark:border-zinc-600 dark:hover:border-zinc-200 dark:hover:bg-zinc-800"
        >
          <ImagePlus size={28} /> Add photos
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept={ACCEPT.join(",")}
        multiple
        hidden
        onChange={(e) => {
          Array.from(e.target.files ?? []).forEach(upload);
          e.target.value = "";
        }}
      />
      {pending.some((p) => !p.error) && <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">Uploading…</p>}
    </div>
  );
}
