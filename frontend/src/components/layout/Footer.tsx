import { Globe } from "lucide-react";
import Link from "next/link";

import { GUTTER } from "@/components/explore/grid";

import { ThemeCycleButton } from "./ThemeToggle";

const COLUMNS: { title: string; links: [string, string][] }[] = [
  {
    title: "Support",
    links: [["Help Centre", "/help"], ["Get help with a safety issue", "/help"], ["Cancellation options", "/trips"], ["Identity verification", "/verify-identity"]],
  },
  {
    title: "Hosting",
    links: [["clonebnb your home", "/host"], ["Create a listing", "/host/listings/new"], ["Your reservations", "/host"], ["Find a co-host", "/cohosts"], ["Refer a host", "/refer"]],
  },
  {
    title: "clonebnb",
    links: [["Explore stays", "/"], ["Wishlists", "/wishlists"], ["Trips", "/trips"], ["Messages", "/messages"]],
  },
];

/** Airbnb-style footer: three link columns (stacked on mobile) + bottom bar. */
export function Footer() {
  const year = 2026;
  return (
    <footer className="mt-12 border-t border-zinc-200 bg-[#f7f7f7] text-sm md:text-[15px] dark:border-zinc-800 dark:bg-zinc-900">
      <div className={`${GUTTER} grid gap-6 py-10 md:grid-cols-3 md:gap-8 md:py-12`}>
        {COLUMNS.map((col, i) => (
          <section key={col.title} className={i > 0 ? "border-t border-zinc-200 pt-6 md:border-t-0 md:pt-0 dark:border-zinc-800" : ""}>
            <h3 className="font-semibold">{col.title}</h3>
            <ul className="mt-3 space-y-3 text-zinc-700 md:mt-4 md:space-y-4 dark:text-zinc-400">
              {col.links.map(([label, href]) => (
                <li key={label}>
                  <Link href={href} className="hover:underline">{label}</Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className={`${GUTTER} flex flex-col-reverse gap-3 border-t border-zinc-200 py-6 md:flex-row md:items-center md:justify-between dark:border-zinc-800`}>
        <div className="text-zinc-600 dark:text-zinc-400">
          <p>
            © {year} clonebnb · <span className="hover:underline">Privacy</span> · <span className="hover:underline">Terms</span> ·{" "}
            <span className="hover:underline">Sitemap</span>
          </p>
          <p className="mt-1">clonebnb — demo project, not affiliated with Airbnb</p>
        </div>
        <div className="flex items-center gap-5">
          <ThemeCycleButton />
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Globe size={15} /> English (IN)
          </span>
          <span className="font-semibold">₹ INR</span>
        </div>
      </div>
    </footer>
  );
}
