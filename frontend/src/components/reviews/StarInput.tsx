"use client";

import { Star } from "lucide-react";
import { useState } from "react";

const LABELS = ["", "Terrible", "Bad", "Okay", "Good", "Great"];

/** 1-5 star picker (radio group semantics; hover previews the value). */
export function StarInput({
  label,
  value,
  onChange,
  size = 28,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  size?: number;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div>
      <div role="radiogroup" aria-label={label} className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n === 1 ? "" : "s"}`}
            onMouseEnter={() => setHover(n)}
            onClick={() => onChange(n)}
            className="rounded p-0.5 transition-transform hover:scale-110"
          >
            <Star size={size} strokeWidth={1.5} className={n <= shown ? "fill-zinc-900 stroke-zinc-900 dark:fill-zinc-100 dark:stroke-zinc-100" : "stroke-zinc-400 dark:stroke-zinc-500"} />
          </button>
        ))}
        <span className="ml-2 w-16 text-sm text-zinc-500 dark:text-zinc-400">{LABELS[shown]}</span>
      </div>
    </div>
  );
}
