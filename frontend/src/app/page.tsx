import { Suspense } from "react";

import { CategoryBar } from "@/components/explore/CategoryBar";
import { ListingCardSkeleton } from "@/components/explore/ListingCard";
import { ListingGrid } from "@/components/explore/ListingGrid";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { MobileSearch } from "@/components/search/MobileSearch";

/**
 * Explore page. Search state (category, where/dates/guests, filters, map viewport)
 * lives in the URL and is read client-side, hence the Suspense boundaries.
 */
export default function Home() {
  return (
    <>
      <Header>
        <div className="md:hidden">
          <Suspense fallback={<div className="mx-6 mt-3 h-[58px] rounded-full border border-zinc-200" />}>
            <MobileSearch />
          </Suspense>
        </div>
        <Suspense fallback={<div className="h-[78px]" />}>
          <CategoryBar />
        </Suspense>
      </Header>
      <main className="flex-1 px-6 pt-6 md:px-10 xl:px-20">
        <Suspense
          fallback={
            <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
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
