import { Suspense } from "react";

import { CheckoutView } from "@/components/checkout/CheckoutView";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";

/** Checkout. Stay details come from the query string (?check_in&check_out&guests). */
export default function BookPage({ params }: PageProps<"/book/[id]">) {
  return (
    <>
      <Header wide={false} />
      <main className="flex-1">
        <Suspense fallback={<div className="mx-auto h-96 max-w-[1120px] animate-pulse px-6" />}>
          <Book params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

async function Book({ params }: { params: PageProps<"/book/[id]">["params"] }) {
  const { id } = await params;
  return <CheckoutView listingId={id} />;
}
