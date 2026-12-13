import { GUTTER } from "@/components/explore/grid";
import { AllRows } from "@/components/home/AllRows";
import { HomeHeader } from "@/components/home/HomeHeader";
import { Footer } from "@/components/layout/Footer";

/** "All" tab: homes, experiences and services mixed, with the home page's header. */
export default function Page() {
  return (
    <>
      <HomeHeader />
      <main className={`${GUTTER} flex-1 pt-2 md:pt-4`}>
        <AllRows />
      </main>
      <Footer />
    </>
  );
}
