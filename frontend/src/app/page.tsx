import { Suspense } from "react";

import { CategoryBar } from "@/components/explore/CategoryBar";
import { GRID, GUTTER } from "@/components/explore/grid";
import { ListingCardSkeleton } from "@/components/explore/ListingCard";
import { ListingGrid } from "@/components/explore/ListingGrid";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { FiltersButton } from "@/components/search/FiltersButton";
import { MobileSearch } from "@/components/search/MobileSearch";

/**
 * Explore page. Search state (category, where/dates/guests, filters, map viewport)
 * lives in the URL and is read client-side, hence the Suspense boundaries.
 * On mobile the header is just the "Where to?" pill + a round Filters button.
 */
export default function Home() {
  return (
    <>
      <Header exploreMobile>
        <div className="flex items-center gap-3 px-6 pt-3 md:hidden">
          <Suspense fallback={<div className="h-[58px] flex-1 rounded-full border border-zinc-200 dark:border-zinc-800" />}>
            <div className="min-w-0 flex-1">
              <MobileSearch />
            </div>
            <FiltersButton compact />
          </Suspense>
        </div>
        <Suspense fallback={<div className="h-[78px]" />}>
          <CategoryBar />
        </Suspense>
      </Header>
      <main className={`${GUTTER} flex-1 pt-6`}>
        <Suspense
          fallback={
            <div className={GRID}>
              {Array.from({ length: 12 }, (_, i) => <ListingCardSkeleton key={i} />)}
            </div>
          }
        >
          <ListingGrid />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
