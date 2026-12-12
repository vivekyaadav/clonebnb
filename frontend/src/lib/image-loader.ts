"use client";

/**
 * next/image loader for imgproxy presets: /img/w<width>/<object key>.
 * `src` is the object key in the photo bucket. Requested widths are rounded up to
 * the nearest preset so the CDN only ever sees five distinct URLs per photo.
 */
const PRESETS = [320, 480, 720, 960, 1440];
const IMG_BASE = process.env.NEXT_PUBLIC_IMG_BASE ?? "/img";

export default function imgproxyLoader({ src, width }: { src: string; width: number }) {
  if (src.startsWith("/") || src.startsWith("http")) return src; // static/public assets
  const preset = PRESETS.find((p) => p >= width) ?? PRESETS[PRESETS.length - 1];
  return `${IMG_BASE}/w${preset}/${src}`;
}
