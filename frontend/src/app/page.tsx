import { Suspense } from "react";

import { GUTTER } from "@/components/explore/grid";
import { Explore } from "@/components/home/Explore";
import { HomeRowsSkeleton } from "@/components/home/HomeRows";
import { Footer } from "@/components/layout/Footer";
import { Logo } from "@/components/layout/Logo";

/**
 * Home and browse page. Which one is shown depends on the query string, which is
 * read client-side (hence the Suspense boundary; its fallback is the static shell).
 */
export default function Home() {
  return (
    <>
      <Suspense
        fallback={
          <>
            <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <div className={`${GUTTER} flex h-20 items-center`}>
                <Logo />
              </div>
            </header>
            <main className={`${GUTTER} flex-1 pt-4`}>
              <HomeRowsSkeleton />
            </main>
          </>
        }
      >
        <Explore />
      </Suspense>
      <Footer />
    </>
  );
}
