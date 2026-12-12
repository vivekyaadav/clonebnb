import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { TripsView } from "@/components/trips/TripsView";

export default function TripsPage() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <TripsView />
      </main>
      <Footer />
    </>
  );
}
