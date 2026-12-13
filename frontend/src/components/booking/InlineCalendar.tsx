"use client";

import { DatePanel } from "./DatePanel";
import type { Stay } from "./useStay";

/** The "Select check-in date" calendar section in the listing body: one month on
 *  phones (as in Airbnb's mobile page), two side by side from md up. Both share `stay`. */
export function InlineCalendar({ stay, city }: { stay: Stay; city: string }) {
  return (
    <section className="border-t border-zinc-200 py-8 md:py-12 dark:border-zinc-800">
      <div className="md:hidden">
        <DatePanel stay={stay} city={city} months={1} />
      </div>
      <div className="hidden md:block">
        <DatePanel stay={stay} city={city} />
      </div>
    </section>
  );
}
