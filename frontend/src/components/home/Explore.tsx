"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { useToast } from "@/components/notifications/Toaster";

import { CategoryBar } from "@/components/explore/CategoryBar";
import { GUTTER } from "@/components/explore/grid";
import { ListingGrid } from "@/components/explore/ListingGrid";
import { Header } from "@/components/layout/Header";
import { FilterChips } from "@/components/search/FilterChips";
import { FiltersButton } from "@/components/search/FiltersButton";
import { MobileSearch } from "@/components/search/MobileSearch";
import { isSearch, parseFilters } from "@/lib/search-api";

import { HomeHeader } from "./HomeHeader";
import { HomeRows } from "./HomeRows";

/**
 * "/" with no query string is the home page (tabs, big search bar, destination rows).
 * Any query (a search, a category, map bounds, or ?all=1 from "Show all homes") is the
 * explore view under the compact header: browsing (?all=1, a category) shows the
 * category strip + grid; a search shows Airbnb's filter chips + results list and map.
 */
export function Explore() {
  const sp = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const loginError = sp.get("login_error");
  // Google sign-in failed or was cancelled: say so once and clean up the URL.
  useEffect(() => {
    if (!loginError) return;
    toast.show({ title: "Couldn't sign in with Google", body: "Please try again, or use a demo account." });
    router.replace("/", { scroll: false });
  }, [loginError, router, toast]);

  if ([...sp.keys()].every((k) => k === "login_error")) {
    return (
      <>
        <HomeHeader />
        <main className={`${GUTTER} flex-1 pt-2 md:pt-4`}>
          <HomeRows />
        </main>
      </>
    );
  }
  const searching = isSearch(parseFilters(new URLSearchParams(sp.toString())));
  return (
    <>
      <Header exploreMobile>
        <div className="flex items-center gap-3 px-6 pt-3 md:hidden">
          <div className="min-w-0 flex-1">
            <MobileSearch />
          </div>
          <FiltersButton compact />
        </div>
        {searching ? (
          <div className={`${GUTTER} hidden border-t border-zinc-200 md:block dark:border-zinc-800`}>
            <FilterChips />
          </div>
        ) : (
          <CategoryBar />
        )}
      </Header>
      <main className={`${GUTTER} flex-1 pt-6`}>
        <ListingGrid />
      </main>
    </>
  );
}
