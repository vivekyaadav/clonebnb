"use client";

import { Search, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { shortDate } from "@/lib/dates";
import type { SearchFilters } from "@/lib/search-api";

import { guestsLabel } from "./labels";
import { DatesPanel, type SearchDraft, WherePanel, WhoPanel } from "./panels";

export type Segment = "where" | "when" | "who";

export const draftFrom = (f: SearchFilters): SearchDraft => ({
  q: f.q ?? "",
  check_in: f.check_in,
  check_out: f.check_out,
  adults: f.adults,
  children: f.children,
  infants: f.infants,
  pets: f.pets,
});

const BAR_WIDTH = 850;
const HOME_BAR_TOP = 100; // where the home page's big bar sits (HomeHeader)

/** "24 Dec – 28 Dec", "24 Dec – " while choosing checkout, or null. */
function whenLabel(d: SearchDraft): string | null {
  if (!d.check_in) return null;
  return `${shortDate(d.check_in)} – ${d.check_out ? shortDate(d.check_out) : ""}`;
}

/**
 * Desktop expanded search, Airbnb style: Where / When / Who. The bar turns gray and a
 * white card slides to the active segment; the dropdown below moves and resizes with it.
 *
 * It opens in place: over the home page's own big bar (when the header is expanded) or,
 * from a compact header, on a white band just under it. The header stays visible above
 * the dimmed page (the backdrop sits under the header's z-index, the bar above it).
 */
export function ExpandedSearch({
  initial,
  segment: initialSegment,
  onClose,
  onSearch,
}: {
  initial: SearchDraft;
  segment: Segment;
  onClose: () => void;
  onSearch: (d: SearchDraft) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [segment, setSegment] = useState<Segment | null>(initialSegment);
  const whereInput = useRef<HTMLInputElement>(null);
  const patch = (p: Partial<SearchDraft>) => setDraft((d) => ({ ...d, ...p }));

  // Place the bar: exactly over the expanded home bar, or on a white band that
  // replaces everything under the header's 80px top row (e.g. the filter chips).
  const [layout] = useState(() => {
    if (document.querySelector("header[data-home-expanded]")) return { top: HOME_BAR_TOP, band: 0, below: 0 };
    const bottom = Math.round(document.querySelector("header")?.getBoundingClientRect().bottom ?? 80);
    return { top: 92, band: 80, below: Math.max(bottom, 180) };
  });

  // The sliding white card follows the active segment's box.
  const segRefs = useRef<Record<Segment, HTMLElement | null>>({ where: null, when: null, who: null });
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const el = segment ? segRefs.current[segment] : null;
    setThumb(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
  }, [segment]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => {
    if (segment === "where") whereInput.current?.focus();
  }, [segment]);

  // `layout` defaults to a stacked label + value; Who lays its text and the Search button in a row.
  const seg = (s: Segment, layout = "flex-col justify-center px-8") =>
    `relative z-10 flex h-full min-w-0 rounded-full text-left text-sm transition-colors duration-200 ${layout} ${
      segment === s ? "" : segment ? "hover:bg-zinc-300/60 dark:hover:bg-zinc-700" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
    }`;
  const clear = (p: Partial<SearchDraft>, right = "right-3") => (
    <span
      role="button"
      tabIndex={0}
      aria-label="Clear"
      onClick={(e) => {
        e.stopPropagation();
        patch(p);
      }}
      onKeyDown={(e) => e.key === "Enter" && patch(p)}
      className={`absolute ${right} top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-700 dark:hover:bg-zinc-600`}
    >
      <X size={12} strokeWidth={3} />
    </span>
  );
  const who = guestsLabel(draft);
  const when = whenLabel(draft);

  // Dropdown geometry under the 850px bar: Where left, When full width, Who right.
  const inner = BAR_WIDTH;
  const panel = segment === "where" ? { left: 0, width: 420 } : segment === "who" ? { left: inner - 400, width: 400 } : { left: 0, width: inner };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Search">
      {/* dims the page under the header (z-30); the header stays visible and usable */}
      <div className="fixed inset-x-0 bottom-0 z-20 bg-black/25 dark:bg-black/60" style={{ top: 0 }} onClick={onClose} />
      {layout.band > 0 && (
        <div
          className="fixed inset-x-0 z-40 border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
          style={{ top: layout.band, height: layout.below - layout.band }}
          onClick={onClose}
        />
      )}
      <div className="fixed left-1/2 z-50 w-full -translate-x-1/2 px-6" style={{ top: layout.top, maxWidth: BAR_WIDTH + 48 }}>
        <div
          className={`relative grid h-16 grid-cols-3 rounded-full border transition-colors duration-200 ${
            segment
              ? "border-transparent bg-[#ebebeb] dark:bg-zinc-800"
              : "border-zinc-200 bg-white shadow-[0_3px_12px_rgba(0,0,0,0.1)] dark:border-zinc-700 dark:bg-zinc-900"
          }`}
        >
          {/* the white card that slides between segments */}
          <div
            aria-hidden
            className={`absolute inset-y-0 rounded-full bg-white shadow-[0_6px_20px_rgba(0,0,0,0.18)] transition-[left,width,opacity] duration-300 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none dark:bg-zinc-900 ${
              thumb ? "opacity-100" : "opacity-0"
            }`}
            style={thumb ?? undefined}
          />
          <label ref={(el) => void (segRefs.current.where = el)} className={seg("where")} onClick={() => setSegment("where")}>
            <span className="text-xs font-semibold">Where</span>
            <input
              ref={whereInput}
              value={draft.q}
              onChange={(e) => patch({ q: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && onSearch(draft)}
              placeholder="Search destinations"
              className="w-full truncate bg-transparent pr-6 outline-none placeholder:text-zinc-500 dark:placeholder:text-zinc-400"
            />
            {segment === "where" && draft.q && clear({ q: "" })}
          </label>
          <button
            ref={(el) => void (segRefs.current.when = el)}
            type="button"
            className={seg("when")}
            onClick={() => setSegment("when")}
          >
            <span className="text-xs font-semibold">When</span>
            <span className={`truncate ${when ? "" : "text-zinc-500 dark:text-zinc-400"}`}>{when ?? "Add dates"}</span>
            {segment === "when" && draft.check_in && clear({ check_in: null, check_out: null })}
          </button>
          <div
            ref={(el) => void (segRefs.current.who = el)}
            className={seg("who", "flex-row items-center justify-between gap-2 pl-8 pr-2")}
            onClick={() => setSegment("who")}
          >
            <span className="min-w-0">
              <span className="block text-xs font-semibold">Who</span>
              <span className={`block truncate ${who ? "" : "text-zinc-500 dark:text-zinc-400"}`}>{who ?? "Add guests"}</span>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSearch(draft);
              }}
              className="flex h-12 shrink-0 items-center gap-2 overflow-hidden rounded-full bg-brand px-3.5 font-semibold text-white transition-all duration-300 hover:brightness-95"
            >
              <Search size={18} strokeWidth={3} className="shrink-0" />
              <span className={`transition-all duration-300 ${segment ? "max-w-20 opacity-100" : "max-w-0 opacity-0"}`}>Search</span>
            </button>
          </div>
        </div>

        {segment && (
          <div
            className="absolute top-[76px] z-10 overflow-hidden rounded-[32px] bg-white shadow-[0_8px_28px_rgba(0,0,0,0.28)] transition-[left,width] duration-300 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none dark:bg-zinc-900 dark:shadow-black/60 dark:ring-1 dark:ring-zinc-800"
            style={{ left: 24 + panel.left, width: panel.width }}
          >
            <div key={segment} className="animate-panel-in p-6">
              {segment === "where" && (
                <WherePanel
                  query={draft.q}
                  onPick={(q) => {
                    patch({ q });
                    setSegment("when");
                  }}
                />
              )}
              {segment === "when" && (
                <div className="px-4">
                  {/* Stays on the calendar after checkout is picked, so the range shows. */}
                  <DatesPanel draft={draft} onChange={(check_in, check_out) => patch({ check_in, check_out })} />
                </div>
              )}
              {segment === "who" && <WhoPanel draft={draft} onChange={patch} />}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
