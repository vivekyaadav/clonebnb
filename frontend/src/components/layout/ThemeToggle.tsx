"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { useHydrated } from "@/lib/auth";

const OPTIONS = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
] as const;

/**
 * Light / Dark / System segmented control (user menu). The chosen theme is only
 * known in the browser, so nothing theme-specific renders until hydration is done
 * (otherwise server and client HTML would differ).
 */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();
  return (
    <div role="radiogroup" aria-label="Appearance" className="flex rounded-full bg-zinc-100 p-1 dark:bg-zinc-800">
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = hydrated && theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={`flex flex-1 items-center justify-center rounded-full py-1.5 ${
              active ? "bg-white shadow-sm dark:bg-zinc-600" : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <Icon size={15} />
          </button>
        );
      })}
    </div>
  );
}

/** Compact footer button that cycles Light -> Dark -> System. */
export function ThemeCycleButton() {
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();
  const current = OPTIONS.find((o) => o.value === theme) ?? OPTIONS[2];
  const next = OPTIONS[(OPTIONS.indexOf(current) + 1) % OPTIONS.length];
  const Icon = hydrated ? current.Icon : Monitor;
  return (
    <button
      type="button"
      onClick={() => setTheme(next.value)}
      aria-label={`Theme: ${hydrated ? current.label : "System"}. Switch to ${next.label}`}
      className="inline-flex items-center gap-1.5 font-semibold hover:underline"
    >
      <Icon size={15} /> {hydrated ? current.label : "System"}
    </button>
  );
}
