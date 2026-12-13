"use client";

import { Search } from "lucide-react";
import { useState } from "react";

import { Modal } from "@/components/ui/Modal";
import { shortDate } from "@/lib/dates";
import { orAnywhere } from "@/lib/search-api";

import { draftFrom } from "./ExpandedSearch";
import { datesLabel, guestsLabel } from "./labels";
import { DatesPanel, type SearchDraft, WherePanel, WhoPanel } from "./panels";
import { useSearchFilters } from "./useSearchFilters";

type Step = "where" | "when" | "who";

/** Mobile: "Where to?" pill that opens a full-screen, step-by-step search.
 *  `home` = the home page's single-line "Start your search" pill. */
export function MobileSearch({ home = false }: { home?: boolean }) {
  const { filters, apply } = useSearchFilters();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("where");
  const [draft, setDraft] = useState<SearchDraft>(() => draftFrom(filters));
  const patch = (p: Partial<SearchDraft>) => setDraft((d) => ({ ...d, ...p }));

  const start = () => {
    setDraft(draftFrom(filters));
    setStep("where");
    setOpen(true);
  };
  const search = () => {
    setOpen(false);
    apply(orAnywhere({ ...filters, ...draft, q: draft.q.trim() || null, bbox: null }));
  };
  const summary = [datesLabel(filters) ?? "Any week", guestsLabel(filters) ?? "Add guests"].join(" · ");

  const card = (s: Step, label: string, value: string, body: React.ReactNode) =>
    step === s ? (
      <section className="rounded-3xl bg-white p-6 shadow-[0_4px_20px_rgba(0,0,0,0.12)] dark:bg-zinc-900">
        <h3 className="mb-4 text-2xl font-semibold">{label}</h3>
        {body}
      </section>
    ) : (
      <button type="button" onClick={() => setStep(s)} className="flex w-full justify-between rounded-2xl bg-white p-5 text-sm shadow-[0_2px_8px_rgba(0,0,0,0.1)] dark:bg-zinc-900">
        <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
        <span className="font-semibold">{value}</span>
      </button>
    );

  return (
    <>
      <button
        type="button"
        onClick={start}
        className="flex w-full items-center gap-4 rounded-full border border-zinc-200 bg-white px-5 py-2.5 text-left shadow-[0_3px_10px_rgba(0,0,0,0.1)] dark:border-zinc-700 dark:bg-zinc-800 dark:shadow-black/40"
      >
        {home ? (
          <span className="flex w-full items-center justify-center gap-2 py-1.5 text-sm font-semibold">
            <Search size={16} strokeWidth={2.5} /> Start your search
          </span>
        ) : (
          <>
            <Search size={20} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{filters.q ?? "Where to?"}</span>
              <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">{summary}</span>
            </span>
          </>
        )}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} size="full" title="Stays">
        <div className="flex min-h-full flex-col bg-zinc-100 dark:bg-zinc-800">
          <div className="flex-1 space-y-3 p-3">
            {card(
              "where",
              "Where to?",
              draft.q || "I'm flexible",
              <>
                <input
                  autoFocus
                  value={draft.q}
                  onChange={(e) => patch({ q: e.target.value })}
                  placeholder="Search destinations"
                  className="mb-4 w-full rounded-xl border border-zinc-400 px-4 py-3 outline-none focus:border-zinc-900 dark:focus:border-zinc-100 dark:border-zinc-500"
                />
                <WherePanel
                  query={draft.q}
                  onPick={(q) => {
                    patch({ q });
                    setStep("when");
                  }}
                />
              </>,
            )}
            {card(
              "when",
              "When's your trip?",
              draft.check_in && draft.check_out ? `${shortDate(draft.check_in)} – ${shortDate(draft.check_out)}` : "Add dates",
              <DatesPanel
                draft={draft}
                months={1}
                onChange={(check_in, check_out) => {
                  patch({ check_in, check_out });
                  if (check_out) setStep("who");
                }}
              />,
            )}
            {card("who", "Who's coming?", guestsLabel(draft) ?? "Add guests", <WhoPanel draft={draft} onChange={patch} />)}
          </div>
          <div className="sticky bottom-0 flex items-center justify-between border-t border-zinc-200 bg-white px-6 py-4 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => setDraft({ q: "", check_in: null, check_out: null, adults: 0, children: 0, infants: 0, pets: 0 })}
            >
              Clear all
            </button>
            <button type="button" onClick={search} className="flex items-center gap-2 rounded-lg bg-brand px-6 py-3 font-semibold text-white">
              <Search size={16} strokeWidth={3} /> Search
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
