import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { HostDashboard } from "@/components/host/HostDashboard";

export default function HostPage() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <HostDashboard />
      </main>
      <Footer />
    </>
  );
}
