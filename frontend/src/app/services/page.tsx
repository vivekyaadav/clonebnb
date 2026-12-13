import { Suspense } from "react";

import { GUTTER } from "@/components/explore/grid";
import { HomeHeader } from "@/components/home/HomeHeader";
import { Footer } from "@/components/layout/Footer";
import { OfferingsPage } from "@/components/offerings/OfferingsPage";

/** Services tab: same header as Homes; the category bar reads ?category= client-side. */
export default function Page() {
  return (
    <>
      <HomeHeader />
      <main className={`${GUTTER} flex-1 pt-4 md:pt-6`}>
        <Suspense>
          <OfferingsPage kind="service" />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
