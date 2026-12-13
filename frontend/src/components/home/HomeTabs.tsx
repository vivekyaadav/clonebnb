"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BalloonArt, BellArt, HouseArt } from "@/components/ui/Illustrations";

const TABS = [
  { href: "/", label: "Homes", Art: HouseArt },
  { href: "/experiences", label: "Experiences", Art: BalloonArt },
  { href: "/services", label: "Services", Art: BellArt },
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
      {TABS.map(({ href, label, Art }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`group relative flex items-center font-medium transition-colors ${
              inline ? "h-[72px] gap-1.5 px-4 text-base" : "flex-col gap-0.5 pb-2.5 pt-1 text-xs"
            } ${active ? "text-zinc-900 dark:text-zinc-100" : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"}`}
          >
            <Art size={inline ? 48 : 40} className="transition-transform duration-200 group-hover:scale-110" />
            <span className={active ? "font-semibold" : ""}>{label}</span>
            <span
              className={`absolute bottom-0 h-0.5 rounded-full bg-current transition-all ${
                inline ? "left-4 right-4 h-[3px]" : "left-1/2 w-12 -translate-x-1/2"
              } ${active ? "opacity-100" : "opacity-0"}`}
            />
          </Link>
        );
      })}
    </nav>
  );
}
