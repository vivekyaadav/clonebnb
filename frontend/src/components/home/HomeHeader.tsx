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

  return (
    <header
      className={`sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 ${
        compact ? "bg-white dark:bg-zinc-900" : "bg-gradient-to-b from-white to-[#f7f7f7] dark:from-zinc-900 dark:to-zinc-900"
      }`}
    >
      {/* desktop / tablet */}
      <div className={`${GUTTER} hidden items-center justify-between gap-4 md:flex ${compact ? "h-20" : "h-24"}`}>
        <div className="flex-1">
          <Logo />
        </div>
        <div>{compact ? <SearchPill /> : <HomeTabs inline />}</div>
        <div className="flex flex-1 justify-end">
          <UserMenu />
        </div>
      </div>
      <div className={`${GUTTER} hidden md:block ${compact ? "md:hidden" : "pb-8 pt-1"}`}>
        <Suspense fallback={<div className="mx-auto h-16 max-w-[850px] rounded-full border border-zinc-200 dark:border-zinc-700" />}>
          <HomeSearchBar />
        </Suspense>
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
  );
}
