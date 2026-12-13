"use client";

import { Suspense, useEffect, useState } from "react";

import { GUTTER } from "@/components/explore/grid";
import { Logo } from "@/components/layout/Logo";
import { SearchPill } from "@/components/layout/SearchPill";
import { UserMenu } from "@/components/layout/UserMenu";
import { MobileSearch } from "@/components/search/MobileSearch";

import { HomeSearchBar } from "./HomeSearchBar";
import { HomeTabs } from "./HomeTabs";

/**
 * Home page header, laid out like Airbnb's current home page:
 * - desktop: logo | Homes / Experiences / Services | host link + menu, with the
 *   large search bar underneath. After scrolling down it collapses into the usual
 *   one-row header with the compact search pill (and expands again at the top).
 * - mobile: a "Start your search" pill above the three tabs; account actions live
 *   in the bottom tab bar.
 */
export function HomeHeader() {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    // Hysteresis so the height change itself can't flip the state back and forth.
    const onScroll = () => setCompact((c) => (c ? window.scrollY > 10 : window.scrollY > 80));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Both states stay mounted so the change can animate: the big Where / When / Who bar
  // shrinks and slides up into the compact pill (and back), the tabs fade out, and the
  // header height eases between 196px and 80px. `inert` keeps the hidden copy out of
  // the tab order. Reduced-motion users get the instant switch.
  const ease = "transition-all duration-300 ease-out motion-reduce:transition-none";
  // Desktop: the header is fixed over a spacer of its full height, so shrinking it never
  // moves the page (no layout shift, and scroll anchoring can't bounce the state).
  return (
    <>
    <header
      data-home-expanded={compact ? undefined : ""}
      className="sticky top-0 z-30 md:fixed md:inset-x-0 border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      {/* Airbnb's soft gray hero band, faded out in the compact state */}
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 hidden bg-gradient-to-b from-white to-[#f7f7f7] md:block dark:hidden ${ease} ${compact ? "opacity-0" : "opacity-100"}`}
      />

      {/* desktop / tablet */}
      <div className={`${GUTTER} relative hidden items-center justify-between gap-4 md:flex ${ease} ${compact ? "h-20" : "h-24"}`}>
        <div className="flex-1">
          <Logo />
        </div>
        <div className="grid place-items-center [&>*]:col-start-1 [&>*]:row-start-1">
          <div inert={compact} className={`${ease} ${compact ? "pointer-events-none -translate-y-4 scale-90 opacity-0" : ""}`}>
            <HomeTabs inline />
          </div>
          <div
            inert={!compact}
            className={`${ease} ${compact ? "" : "pointer-events-none translate-y-[84px] scale-x-[2.2] scale-y-[1.23] opacity-0"}`}
          >
            <SearchPill />
          </div>
        </div>
        <div className="flex flex-1 justify-end">
          <UserMenu />
        </div>
      </div>
      <div className={`${GUTTER} relative hidden md:block ${ease} ${compact ? "h-0" : "h-[100px]"}`}>
        <div
          inert={compact}
          className={`origin-center pt-1 ${ease} ${compact ? "pointer-events-none -translate-y-[76px] scale-x-[0.45] scale-y-[0.8] opacity-0" : ""}`}
        >
          <Suspense fallback={<div className="mx-auto h-16 max-w-[850px] rounded-full border border-zinc-200 dark:border-zinc-700" />}>
            <HomeSearchBar />
          </Suspense>
        </div>
      </div>

      {/* mobile */}
      <div className="px-6 pt-3 md:hidden">
        <Suspense fallback={<div className="h-[50px] rounded-full border border-zinc-200 dark:border-zinc-700" />}>
          <MobileSearch home />
        </Suspense>
        <div className="mt-2">
          <HomeTabs />
        </div>
      </div>
    </header>
    <div aria-hidden className="hidden h-[197px] md:block" />
    </>
  );
}
