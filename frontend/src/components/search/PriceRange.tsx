"use client";

import type { PriceHistogram } from "@/lib/search-api";

/**
 * Price histogram + dual-thumb slider (two overlaid range inputs) + min/max boxes.
 * Values are whole rupees; null = no bound on that side.
 */
export function PriceRange({
  histogram,
  min,
  max,
  onChange,
}: {
  histogram: PriceHistogram | undefined;
  min: number | null;
  max: number | null;
  onChange: (min: number | null, max: number | null) => void;
}) {
  const lo = Math.floor((histogram?.min ?? 50000) / 100);
  const hi = Math.max(lo + 100, Math.ceil((histogram?.max ?? 5000000) / 100));
  const step = Math.max(50, Math.round((hi - lo) / 200 / 50) * 50);
  const a = Math.min(Math.max(min ?? lo, lo), hi);
  const b = Math.max(Math.min(max ?? hi, hi), lo);
  const peak = Math.max(1, ...(histogram?.buckets.map((x) => x.count) ?? [1]));

  const setMin = (v: number) => onChange(v <= lo ? null : Math.min(v, b - step), max);
  const setMax = (v: number) => onChange(min, v >= hi ? null : Math.max(v, a + step));
  const thumb =
    "pointer-events-none absolute inset-x-0 top-0 h-8 w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-8 [&::-moz-range-thumb]:w-8 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-zinc-300 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-8 [&::-webkit-slider-thumb]:w-8 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-zinc-300 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md";
  const box = (label: string, value: number, set: (v: number) => void, plus = false) => (
    <label className="flex-1 rounded-xl border border-zinc-300 px-4 py-2 focus-within:border-zinc-900 dark:border-zinc-600 dark:focus-within:border-zinc-100">
      <span className="block text-xs text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className="flex items-center gap-1">
        ₹
        <input
          inputMode="numeric"
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/\D/g, ""));
            if (Number.isFinite(n)) set(n);
          }}
          className="w-full bg-transparent outline-none"
        />
        {plus && "+"}
      </span>
    </label>
  );

  return (
    <div>
      <div className="flex h-20 items-end gap-[2px] px-4" aria-hidden>
        {(histogram?.buckets ?? []).map((bucket) => {
          const inRange = bucket.to / 100 > a && bucket.from / 100 < b;
          return (
            <div
              key={bucket.from}
              className={`flex-1 rounded-t-sm ${inRange ? "bg-brand" : "bg-zinc-300 dark:bg-zinc-600"}`}
              style={{ height: `${Math.max(2, (bucket.count / peak) * 100)}%` }}
            />
          );
        })}
      </div>
      <div className="relative mx-0 h-8">
        <div className="absolute inset-x-4 top-1/2 h-0.5 -translate-y-1/2 bg-zinc-300 dark:bg-zinc-600" />
        <div
          className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900"
          style={{ left: `calc(1rem + ${((a - lo) / (hi - lo)) * 100}% - ${((a - lo) / (hi - lo)) * 2}rem)`, right: `calc(1rem + ${((hi - b) / (hi - lo)) * 100}% - ${((hi - b) / (hi - lo)) * 2}rem)` }}
        />
        <input type="range" aria-label="Minimum price" min={lo} max={hi} step={step} value={a} onChange={(e) => setMin(Number(e.target.value))} className={thumb} />
        <input type="range" aria-label="Maximum price" min={lo} max={hi} step={step} value={b} onChange={(e) => setMax(Number(e.target.value))} className={thumb} />
      </div>
      <div className="mt-6 flex items-center gap-4">
        {box("Minimum", a, (v) => onChange(v <= lo ? null : v, max))}
        <span className="text-zinc-400">–</span>
        {box("Maximum", b, (v) => onChange(min, v >= hi ? null : v), max == null)}
      </div>
    </div>
  );
}
