"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import { Star, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";

import { placeLabel } from "@/components/explore/placeLabel";
import { formatMoney, formatRating } from "@/lib/format";
import type { SearchListing } from "@/lib/search-api";

// Free OpenStreetMap vector tiles, no API key (same as the listing page map);
// OpenFreeMap's dark style in dark mode.
const STYLE = "https://tiles.openfreemap.org/styles/liberty";
const DARK_STYLE = "https://tiles.openfreemap.org/styles/dark";
const styleFor = (theme: string | undefined) => (theme === "dark" ? DARK_STYLE : STYLE);
const INDIA: [number, number] = [78.9, 21.5];

type MapLib = typeof import("maplibre-gl");
type Pin = { marker: import("maplibre-gl").Marker; el: HTMLButtonElement };

const pinPrice = (l: SearchListing) => formatMoney(l.stay_total ?? l.price_per_night);

/**
 * Results map with price pins. Pins mirror the list (hovering a card highlights its
 * pin); clicking a pin opens a small card. With "Search as I move the map" on, a
 * user pan/zoom reports the new viewport as a bbox (west,south,east,north).
 */
export function ResultsMap({
  listings,
  hoveredId,
  bboxActive,
  onMove,
}: {
  listings: SearchListing[];
  hoveredId: string | null;
  bboxActive: boolean;
  onMove: (bbox: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const libRef = useRef<MapLib | null>(null);
  const pins = useRef(new Map<string, Pin>());
  const [ready, setReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchAsMove, setSearchAsMove] = useState(true);
  const { resolvedTheme } = useTheme();
  const themeRef = useRef(resolvedTheme);

  // Latest callbacks/flags for map event handlers registered once.
  const onMoveRef = useRef(onMove);
  const searchAsMoveRef = useRef(searchAsMove);
  useEffect(() => {
    onMoveRef.current = onMove;
    searchAsMoveRef.current = searchAsMove;
    themeRef.current = resolvedTheme;
  });

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let ro: ResizeObserver | undefined;
    import("maplibre-gl").then((lib) => {
      if (cancelled || !container.current) return;
      lib.setWorkerUrl("/vendor/maplibre-gl-worker.mjs"); // see app/vendor/.../route.ts
      const map = new lib.Map({ container: container.current, style: styleFor(themeRef.current), center: INDIA, zoom: 4, attributionControl: { compact: true } });
      map.addControl(new lib.NavigationControl({ showCompass: false }), "top-right");
      map.on("click", () => setSelectedId(null));
      map.on("moveend", (e) => {
        // originalEvent is only set for user-driven moves (not fitBounds).
        if (!("originalEvent" in e) || !e.originalEvent || !searchAsMoveRef.current) return;
        const b = map.getBounds();
        const r = (n: number) => n.toFixed(4);
        onMoveRef.current([r(b.getWest()), r(b.getSouth()), r(b.getEast()), r(b.getNorth())].join(","));
      });
      // The container may start hidden (mobile/toggle): keep the canvas sized.
      ro = new ResizeObserver(() => map.resize());
      ro.observe(container.current);
      mapRef.current = map;
      libRef.current = lib;
      setReady(true);
    });
    return () => {
      cancelled = true;
      ro?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // Theme switch: swap the basemap style (pins are DOM markers, they survive setStyle).
  const appliedStyle = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !resolvedTheme) return;
    const next = styleFor(resolvedTheme);
    if (appliedStyle.current === null) appliedStyle.current = styleFor(themeRef.current);
    if (appliedStyle.current !== next) {
      map.setStyle(next);
      appliedStyle.current = next;
    }
  }, [resolvedTheme, ready]);

  // (Re)build the price pins when results change; fit to them unless the user is driving the viewport.
  useEffect(() => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!ready || !map || !lib) return;
    pins.current.forEach((p) => p.marker.remove());
    pins.current.clear();
    for (const l of listings) {
      const el = document.createElement("button");
      el.type = "button";
      el.textContent = pinPrice(l);
      el.setAttribute("aria-label", `${l.title}, ${pinPrice(l)}`);
      el.className =
        "rounded-full border border-black/10 bg-white px-2.5 py-1 text-sm font-bold text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.25)] transition-transform hover:scale-110 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-100 dark:shadow-black/50";
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        setSelectedId(l.id);
      });
      const marker = new lib.Marker({ element: el }).setLngLat([l.lng, l.lat]).addTo(map);
      pins.current.set(l.id, { marker, el });
    }
    if (!bboxActive && listings.length) {
      const bounds = new lib.LngLatBounds();
      listings.forEach((l) => bounds.extend([l.lng, l.lat]));
      map.fitBounds(bounds, { padding: 64, maxZoom: 12, duration: 0 });
    }
  }, [listings, ready, bboxActive]);

  // Highlight the hovered card's pin and the selected pin.
  useEffect(() => {
    pins.current.forEach(({ el }, id) => {
      const on = id === hoveredId || id === selectedId;
      // selected: black pin (light mode) / white pin (dark mode), like Airbnb
      for (const c of ["!bg-zinc-900", "!text-white", "dark:!bg-white", "dark:!text-zinc-900"]) el.classList.toggle(c, on);
      el.classList.toggle("scale-110", on);
      el.style.zIndex = on ? "2" : "";
    });
  }, [hoveredId, selectedId, listings, ready]);

  const selected = listings.find((l) => l.id === selectedId);

  return (
    <div className="relative h-full w-full overflow-hidden bg-zinc-100 md:rounded-2xl dark:bg-zinc-800">
      <div ref={container} className="h-full w-full" />
      <label className="absolute left-1/2 top-4 flex -translate-x-1/2 cursor-pointer items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold shadow-md dark:bg-zinc-900 dark:shadow-black/50 dark:ring-1 dark:ring-zinc-700">
        <input type="checkbox" checked={searchAsMove} onChange={(e) => setSearchAsMove(e.target.checked)} className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100" />
        Search as I move the map
      </label>
      {selected && (
        <div className="absolute bottom-6 left-1/2 w-[320px] -translate-x-1/2 overflow-hidden rounded-xl bg-white shadow-[0_6px_20px_rgba(0,0,0,0.3)] dark:bg-zinc-900">
          <button
            type="button"
            aria-label="Close"
            onClick={() => setSelectedId(null)}
            className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white text-zinc-900 shadow dark:bg-zinc-800 dark:text-zinc-100"
          >
            <X size={14} />
          </button>
          <Link href={`/rooms/${selected.id}`} className="block">
            <div className="relative aspect-[16/10] bg-zinc-100 dark:bg-zinc-800">
              {selected.photos[0] && <Image src={selected.photos[0].object_key} alt={selected.title} fill sizes="320px" className="object-cover" />}
            </div>
            <div className="p-3 text-[15px]">
              <div className="flex justify-between gap-2">
                <p className="truncate font-semibold">{placeLabel(selected)}</p>
                <span className="flex shrink-0 items-center gap-1">
                  <Star size={12} className="fill-current" />
                  {formatRating(selected.rating_avg)}
                </span>
              </div>
              <p className="truncate text-zinc-500 dark:text-zinc-400">{selected.title}</p>
              <p className="mt-1">
                <span className="font-semibold">{pinPrice(selected)}</span> {selected.stay_total != null ? "total" : "night"}
              </p>
            </div>
          </Link>
        </div>
      )}
    </div>
  );
}
