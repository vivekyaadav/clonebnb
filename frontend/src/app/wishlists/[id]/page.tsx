import { Suspense } from "react";

import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { WishlistDetail } from "@/components/wishlists/WishlistDetail";

export default function WishlistPage({ params }: PageProps<"/wishlists/[id]">) {
  return (
    <>
      <Header />
      <main className="flex-1">
        <Suspense fallback={null}>
          <Detail params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

async function Detail({ params }: { params: PageProps<"/wishlists/[id]">["params"] }) {
  const { id } = await params;
  return <WishlistDetail id={id} />;
}
