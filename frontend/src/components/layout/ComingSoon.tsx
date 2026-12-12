import Link from "next/link";

import { Footer } from "./Footer";
import { Header } from "./Header";

export function ComingSoon({ title, text }: { title: string; text: string }) {
  return (
    <>
      <Header />
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-32 text-center">
        <h1 className="text-[32px] font-semibold">{title}</h1>
        <p className="mt-3 max-w-md text-zinc-500 dark:text-zinc-400">{text}</p>
        <Link href="/" className="mt-8 rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
          Start exploring
        </Link>
      </main>
      <Footer />
    </>
  );
}
