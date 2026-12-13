import { ReferHost } from "@/components/hosting/ReferHost";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";

export const metadata = { title: "Refer a host · clonebnb" };

export default function Page() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <ReferHost />
      </main>
      <Footer />
    </>
  );
}
