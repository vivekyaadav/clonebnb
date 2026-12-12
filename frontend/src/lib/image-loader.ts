"use client";

/**
 * next/image loader for imgproxy presets: <IMG_BASE>/insecure/w<width>/plain/<object key>.
 * IMG_BASE is "/img" locally (Caddy strips it and proxies to imgproxy) and
 * https://clonebnb-img.viveklabs.in in production (Cloudflare -> imgproxy directly).
 * `src` is the object key in the photo bucket. Requested widths are rounded up to
 * the nearest preset so the CDN only ever sees five distinct URLs per photo.
 */
const PRESETS = [320, 480, 720, 960, 1440];
const IMG_BASE = process.env.NEXT_PUBLIC_IMG_BASE ?? "/img";

export default function imgproxyLoader({ src, width }: { src: string; width: number }) {
  if (src.startsWith("/") || src.startsWith("http")) return src; // static/public assets
  const preset = PRESETS.find((p) => p >= width) ?? PRESETS[PRESETS.length - 1];
  // "insecure" = unsigned URL; safe because imgproxy only accepts our presets (ADR 0006).
  return `${IMG_BASE}/insecure/w${preset}/plain/${src}`;
}
