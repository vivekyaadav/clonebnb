"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import { useEffect, useRef } from "react";

// Free OpenStreetMap vector tiles, no API key (https://openfreemap.org).
const STYLE = "https://tiles.openfreemap.org/styles/liberty";

/** "Where you'll be": approximate location, like Airbnb shows before booking. */
export function LocationMap({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: import("maplibre-gl").Map | undefined;
    let cancelled = false;
    // maplibre touches `window`, so load it only in the browser.
    import("maplibre-gl").then(({ Map, Marker, NavigationControl, setWorkerUrl }) => {
      if (cancelled || !container.current) return;
      setWorkerUrl("/vendor/maplibre-gl-worker.mjs"); // see app/vendor/.../route.ts
      map = new Map({ container: container.current, style: STYLE, center: [lng, lat], zoom: 12.5, scrollZoom: false, attributionControl: { compact: true } });
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
      const el = document.createElement("div");
      el.className = "flex h-16 w-16 items-center justify-center rounded-full bg-brand/20";
      el.innerHTML =
        '<div class="flex h-11 w-11 items-center justify-center rounded-full bg-brand text-white shadow-lg"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5 12 3l9 7.5V21H3z"/></svg></div>';
      new Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [lat, lng]);

  return (
    <section className="border-t border-zinc-200 py-12">
      <h2 className="mb-6 text-[22px] font-semibold">Where you&apos;ll be</h2>
      <div ref={container} className="h-[480px] overflow-hidden rounded-xl bg-zinc-100" />
      <p className="mt-6 font-semibold">{label}</p>
      <p className="mt-1 text-sm text-zinc-500">Exact location is shared after booking.</p>
    </section>
  );
}
