import { GUTTER } from "@/components/explore/grid";

import { Logo } from "./Logo";
import { SearchPill } from "./SearchPill";
import { UserMenu } from "./UserMenu";

/**
 * Top bar, responsive like Airbnb:
 * - desktop (>= 950px): logo + wordmark, centred search pill, host link, globe, bell, menu
 * - tablet (768-950px): logo mark only, compact pill, bell + menu
 * - mobile (< 768px): `exploreMobile` pages (explore) hide the whole row and show their
 *   own "Where to?" pill in `children`; other pages keep just the logo. Account actions
 *   live in the mobile tab bar. The menu (and its notification stream) stays mounted.
 *
 * `wide` = explore page gutters; otherwise the narrower listing-page container.
 */
export function Header({
  wide = true,
  exploreMobile = false,
  children,
}: {
  wide?: boolean;
  exploreMobile?: boolean;
  children?: React.ReactNode;
}) {
  const container = wide ? GUTTER : "mx-auto max-w-[1120px] px-6 md:px-10 xl:px-0";
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className={`${container} ${exploreMobile ? "hidden md:flex" : "flex"} h-16 items-center justify-between gap-4 md:h-20`}>
        <div className="md:flex-1">
          <Logo />
        </div>
        <div className="hidden md:block">
          <SearchPill />
        </div>
        {/* CSS-hidden (not unmounted) on mobile: keeps the notification stream alive */}
        <div className="hidden flex-1 justify-end md:flex">
          <UserMenu />
        </div>
      </div>
      {children}
    </header>
  );
}
