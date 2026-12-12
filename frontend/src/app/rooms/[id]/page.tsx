import { Suspense } from "react";

import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { ListingSkeleton } from "@/components/listing/ListingSkeleton";
import { ListingView } from "@/components/listing/ListingView";

/** Listing page. `params` is request data, so it is awaited inside a Suspense
 *  boundary (required with cacheComponents); data is then fetched client-side. */
export default function RoomPage({ params }: PageProps<"/rooms/[id]">) {
  return (
    <>
      {/* Mobile listing pages are full-bleed (floating back button), like Airbnb.
          `contents` keeps the header's position: sticky working from md up. */}
      <div className="hidden md:contents">
        <Header wide={false} />
      </div>
      <main className="flex-1">
        <Suspense fallback={<ListingSkeleton />}>
          <Room params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

async function Room({ params }: { params: PageProps<"/rooms/[id]">["params"] }) {
  const { id } = await params;
  return <ListingView id={id} />;
}
