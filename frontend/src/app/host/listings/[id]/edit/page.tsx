import { Suspense } from "react";

import { ListingEditor } from "@/components/host/ListingEditor";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";

export default function EditListingPage({ params }: PageProps<"/host/listings/[id]/edit">) {
  return (
    <>
      <Header wide={false} />
      <main className="flex-1">
        <Suspense fallback={<div className="mx-auto h-96 max-w-[900px] animate-pulse px-6" />}>
          <Edit params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

async function Edit({ params }: { params: PageProps<"/host/listings/[id]/edit">["params"] }) {
  const { id } = await params;
  return <ListingEditor listingId={id} />;
}
