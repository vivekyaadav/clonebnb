import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { ListingEditor } from "@/components/host/ListingEditor";

export default function NewListingPage() {
  return (
    <>
      <Header wide={false} />
      <main className="flex-1">
        <ListingEditor />
      </main>
      <Footer />
    </>
  );
}
