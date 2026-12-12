import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { WishlistsView } from "@/components/wishlists/WishlistsView";

export default function WishlistsPage() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <WishlistsView />
      </main>
      <Footer />
    </>
  );
}
