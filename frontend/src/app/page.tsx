import Image from "next/image";

/** P0 placeholder home page — replaced by the explore grid in P1. */
export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center gap-2 border-b border-zinc-200 px-6 py-5 md:px-20">
        <Image src="/logo.svg" alt="" width={32} height={32} priority />
        <span className="text-xl font-bold tracking-tight text-brand">clonebnb</span>
      </header>
      <main className="flex flex-1 items-center justify-center px-6">
        <p className="text-zinc-500">Scaffold is running. Listings arrive in P1.</p>
      </main>
      <footer className="border-t border-zinc-200 px-6 py-6 text-sm text-zinc-500 md:px-20">
        clonebnb — demo project, not affiliated with Airbnb
      </footer>
    </div>
  );
}
