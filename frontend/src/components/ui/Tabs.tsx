"use client";

/** Underlined tab strip. Controlled by the parent. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="tablist" className="flex gap-8 border-b border-zinc-200 dark:border-zinc-800">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={t.value === value}
          onClick={() => onChange(t.value)}
          className={`-mb-px border-b-2 pb-3 text-sm font-semibold transition-colors ${
            t.value === value ? "border-zinc-900 text-zinc-900 dark:text-zinc-100 dark:border-zinc-100" : "border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          }`}
        >
          {t.label}
          {t.count != null && <span className="ml-1.5 text-zinc-400">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
