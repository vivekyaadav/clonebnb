import { Search } from "lucide-react";

/** Collapsed search bar. Becomes the expanded where/dates/guests search in P3 (search service). */
export function SearchPill() {
  return (
    <button
      type="button"
      className="flex items-center rounded-full border border-zinc-200 py-2 pl-6 pr-2 text-sm shadow-[0_1px_2px_rgba(0,0,0,0.08),0_4px_12px_rgba(0,0,0,0.05)] transition-shadow hover:shadow-[0_2px_4px_rgba(0,0,0,0.18)]"
    >
      <span className="font-medium">Anywhere</span>
      <span className="mx-4 h-6 w-px bg-zinc-300" />
      <span className="font-medium">Any week</span>
      <span className="mx-4 h-6 w-px bg-zinc-300" />
      <span className="text-zinc-500">Add guests</span>
      <span className="ml-3 flex h-8 w-8 items-center justify-center rounded-full bg-brand text-white">
        <Search size={14} strokeWidth={3} />
      </span>
    </button>
  );
}
