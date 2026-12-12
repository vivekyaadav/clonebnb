import { Suspense } from "react";

import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { TripDetail } from "@/components/trips/TripDetail";

export default function TripPage({ params }: PageProps<"/trips/[id]">) {
  return (
    <>
      <Header wide={false} />
      <main className="flex-1">
        <Suspense fallback={<div className="mx-auto h-96 max-w-[1120px] animate-pulse px-6" />}>
          <Trip params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

async function Trip({ params }: { params: PageProps<"/trips/[id]">["params"] }) {
  const { id } = await params;
  return <TripDetail id={id} />;
}
