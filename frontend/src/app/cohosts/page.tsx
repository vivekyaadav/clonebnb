import { CoHostDirectory } from "@/components/hosting/CoHostDirectory";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";

export const metadata = { title: "Find a co-host · clonebnb" };

export default function Page() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <CoHostDirectory />
      </main>
      <Footer />
    </>
  );
}
