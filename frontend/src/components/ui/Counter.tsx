import { Minus, Plus } from "lucide-react";

/** Airbnb-style "– n +" stepper row. */
export function Counter({
  label,
  hint,
  value,
  min = 0,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min?: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  const btn =
    "flex h-8 w-8 items-center justify-center rounded-full border border-zinc-400 text-zinc-600 hover:border-zinc-900 hover:text-zinc-900 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:text-zinc-200 dark:disabled:border-zinc-800 dark:disabled:text-zinc-700 dark:hover:border-zinc-100 dark:text-zinc-400 dark:border-zinc-500 dark:hover:text-zinc-100";
  return (
    <div className="flex items-center justify-between py-4">
      <div>
        <p className="font-medium">{label}</p>
        {hint && <p className="text-sm text-zinc-500 dark:text-zinc-400">{hint}</p>}
      </div>
      <div className="flex items-center gap-4">
        <button type="button" className={btn} aria-label={`Decrease ${label}`} disabled={value - step < min} onClick={() => onChange(value - step)}>
          <Minus size={14} />
        </button>
        <span className="w-6 text-center tabular-nums">{value}</span>
        <button type="button" className={btn} aria-label={`Increase ${label}`} disabled={value + step > max} onClick={() => onChange(value + step)}>
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}
