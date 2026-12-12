"use client";

import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { shortDate } from "@/lib/dates";
import type { SearchFilters } from "@/lib/search-api";

import { guestsLabel } from "./labels";
import { DatesPanel, type SearchDraft, WherePanel, WhoPanel } from "./panels";

export type Segment = "where" | "checkin" | "checkout" | "who";

export const draftFrom = (f: SearchFilters): SearchDraft => ({
  q: f.q ?? "",
  check_in: f.check_in,
  check_out: f.check_out,
  adults: f.adults,
  children: f.children,
  infants: f.infants,
  pets: f.pets,
});

/**
 * Desktop expanded search (Airbnb's big Where / Check in / Check out / Who bar).
 * Rendered as an overlay under a white header band; the rest of the page is dimmed
 * and clicking it closes the bar.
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => {
    if (segment === "where") whereInput.current?.focus();
  }, [segment]);

  const seg = (s: Segment) =>
    `relative flex h-full flex-col justify-center rounded-full px-8 text-left text-sm transition-colors ${
      segment === s ? "bg-white shadow-[0_6px_20px_rgba(0,0,0,0.2)] dark:bg-zinc-900" : segment ? "hover:bg-zinc-200 dark:hover:bg-zinc-700" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
    }`;
  const clear = (p: Partial<SearchDraft>) => (
    <span
      role="button"
      tabIndex={0}
      aria-label="Clear"
      onClick={(e) => {
        e.stopPropagation();
        patch(p);
      }}
      onKeyDown={(e) => e.key === "Enter" && patch(p)}
      className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-700 dark:hover:bg-zinc-600"
    >
      <X size={12} strokeWidth={3} />
    </span>
  );
  const who = guestsLabel(draft);

  return createPortal(
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Search">
      <div className="absolute inset-0 bg-black/25 dark:bg-black/60" onClick={onClose} />
      <div className="relative border-b border-zinc-200 bg-white pb-6 pt-5 dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-center text-base font-semibold">Stays</p>
        <div className="relative mx-auto mt-5 max-w-[850px] px-6">
          <div className={`grid h-16 grid-cols-[1.4fr_1fr_1fr_1.4fr] rounded-full border border-zinc-200 ${segment ? "bg-zinc-100 dark:bg-zinc-800" : "bg-white dark:bg-zinc-900"} dark:border-zinc-800`}>
            <label className={seg("where")} onClick={() => setSegment("where")}>
              <span className="text-xs font-semibold">Where</span>
              <input
                ref={whereInput}
                value={draft.q}
                onChange={(e) => patch({ q: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && onSearch(draft)}
                placeholder="Search destinations"
                className="w-full truncate bg-transparent outline-none placeholder:text-zinc-500 dark:placeholder:text-zinc-400"
              />
              {segment === "where" && draft.q && clear({ q: "" })}
            </label>
            <button type="button" className={seg("checkin")} onClick={() => setSegment("checkin")}>
              <span className="text-xs font-semibold">Check in</span>
              <span className={draft.check_in ? "" : "text-zinc-500 dark:text-zinc-400"}>{draft.check_in ? shortDate(draft.check_in) : "Add dates"}</span>
              {segment === "checkin" && draft.check_in && clear({ check_in: null, check_out: null })}
            </button>
            <button type="button" className={seg("checkout")} onClick={() => setSegment("checkout")}>
              <span className="text-xs font-semibold">Check out</span>
              <span className={draft.check_out ? "" : "text-zinc-500 dark:text-zinc-400"}>{draft.check_out ? shortDate(draft.check_out) : "Add dates"}</span>
              {segment === "checkout" && draft.check_out && clear({ check_out: null })}
            </button>
            <div className={`${seg("who")} !flex-row items-center justify-between !pr-2`} onClick={() => setSegment("who")}>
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
                className="flex h-12 shrink-0 items-center gap-2 rounded-full bg-brand px-4 font-semibold text-white hover:brightness-95"
              >
                <Search size={18} strokeWidth={3} />
                {segment && <span>Search</span>}
              </button>
            </div>
          </div>

          {segment && (
            <div
              className={`absolute top-[76px] z-10 rounded-[32px] bg-white p-6 shadow-[0_8px_28px_rgba(0,0,0,0.28)] dark:bg-zinc-900 dark:shadow-black/60 dark:ring-1 dark:ring-zinc-800 ${
                segment === "where" ? "left-6 w-[420px]" : segment === "who" ? "right-6 w-[400px]" : "inset-x-6"
              }`}
            >
              {segment === "where" && (
                <WherePanel
                  query={draft.q}
                  onPick={(q) => {
                    patch({ q });
                    setSegment("checkin");
                  }}
                />
              )}
              {(segment === "checkin" || segment === "checkout") && (
                <div className="px-4">
                  <DatesPanel
                    draft={draft}
                    onChange={(check_in, check_out) => {
                      patch({ check_in, check_out });
                      setSegment(check_out ? "who" : check_in ? "checkout" : "checkin");
                    }}
                  />
                </div>
              )}
              {segment === "who" && <WhoPanel draft={draft} onChange={patch} />}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
