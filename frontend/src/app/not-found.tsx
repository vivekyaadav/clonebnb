import Link from "next/link";

import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";

/** Airbnb-style 404: big friendly heading + a few helpful links. */
export default function NotFound() {
  return (
    <>
      <Header />
      <main className="mx-auto flex w-full max-w-[1120px] flex-1 flex-col gap-10 px-6 py-16 md:flex-row md:items-center md:px-10 md:py-28">
        <div className="flex-1">
          <h1 className="text-6xl font-bold tracking-tight md:text-8xl">Oops!</h1>
          <p className="mt-4 text-2xl font-medium md:text-3xl">We can&apos;t seem to find the page you&apos;re looking for.</p>
          <p className="mt-4 text-sm font-semibold text-zinc-500 dark:text-zinc-400">Error code: 404</p>
          <p className="mt-6 text-sm">Here are some helpful links instead:</p>
          <ul className="mt-3 space-y-2 text-sm underline">
            <li><Link href="/">Home</Link></li>
            <li><Link href="/trips">Trips</Link></li>
            <li><Link href="/wishlists">Wishlists</Link></li>
            <li><Link href="/host">Hosting</Link></li>
          </ul>
        </div>
        <div aria-hidden className="hidden flex-1 justify-center md:flex">
          <span className="flex h-64 w-64 items-center justify-center rounded-full bg-zinc-100 text-8xl font-bold text-brand dark:bg-zinc-800">
            404
          </span>
        </div>
      </main>
      <Footer />
    </>
  );
}
