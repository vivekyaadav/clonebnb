import Link from "next/link";

/** clonebnb's own mark: a rounded "c" tile. Deliberately not Airbnb's logo. */
export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-1.5 text-brand" aria-label="clonebnb home">
      <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden>
        <rect width="32" height="32" rx="8" fill="currentColor" />
        <path d="M21 11.5a6 6 0 1 0 0 9" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
      <span className="hidden text-[22px] font-bold tracking-tight lg:inline">clonebnb</span>
    </Link>
  );
}
