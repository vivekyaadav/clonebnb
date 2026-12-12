"use client";

import { DatePanel } from "./DatePanel";
import type { Stay } from "./useStay";

/** The "Select check-in date" calendar section in the listing body (desktop/tablet). */
export function InlineCalendar({ stay, city }: { stay: Stay; city: string }) {
  return (
    <section className="hidden border-t border-zinc-200 py-12 md:block dark:border-zinc-800">
      <DatePanel stay={stay} city={city} />
    </section>
  );
}
