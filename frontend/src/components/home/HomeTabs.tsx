"use client";

import { Compass, ConciergeBell, House } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Homes", Icon: House, isNew: false },
  { href: "/experiences", label: "Experiences", Icon: Compass, isNew: true },
  { href: "/services", label: "Services", Icon: ConciergeBell, isNew: true },
] as const;

/**
 * Airbnb's top-level "Homes / Experiences / Services" switch. clonebnb only books
 * homes; the other two tabs lead to "Coming soon" pages.
 * `inline` = desktop header (icon beside the label); otherwise the mobile layout
 * (icon above the label, full-width row).
 */
export function HomeTabs({ inline = false }: { inline?: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="What to book" className={inline ? "flex items-center gap-2" : "grid grid-cols-3"}>
      {TABS.map(({ href, label, Icon, isNew }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`group relative flex items-center text-sm font-medium transition-colors ${
              inline ? "h-14 gap-2 px-3" : "flex-col gap-1 pb-2.5 pt-1"
            } ${active ? "text-zinc-900 dark:text-zinc-100" : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"}`}
          >
            <span className="relative">
              <Icon size={inline ? 26 : 24} strokeWidth={1.6} className={`transition-transform ${active ? "" : "group-hover:scale-110"}`} />
              {isNew && (
                <span className="absolute -right-5 -top-2 rounded-full bg-zinc-700 px-1.5 py-px text-[9px] font-bold uppercase leading-3 tracking-wide text-white dark:bg-zinc-300 dark:text-zinc-900">
                  New
                </span>
              )}
            </span>
            <span className={active ? "font-semibold" : ""}>{label}</span>
            <span
              className={`absolute bottom-0 h-0.5 rounded-full bg-current transition-all ${
                inline ? "left-3 right-3" : "left-1/2 w-12 -translate-x-1/2"
              } ${active ? "opacity-100" : "opacity-0"}`}
            />
          </Link>
        );
      })}
    </nav>
  );
}
