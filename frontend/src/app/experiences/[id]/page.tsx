import { Suspense } from "react";

import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { OfferingView } from "@/components/offerings/OfferingView";

export default function Page({ params }: PageProps<"/experiences/[id]">) {
  return (
    <>
      <div className="hidden md:contents">
        <Header wide={false} />
      </div>
      <main className="flex-1">
        <Suspense>
          <Offering params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

async function Offering({ params }: { params: PageProps<"/experiences/[id]">["params"] }) {
  const { id } = await params;
  return <OfferingView id={id} />;
}
