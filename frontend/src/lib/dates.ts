/** Date helpers for stays. Stays are half-open [check_in, check_out): the checkout
 *  date is not a booked night. Dates travel as "YYYY-MM-DD" and are handled as
 *  local-midnight Date objects in the UI so calendars never shift by a timezone. */

import { addDays, differenceInCalendarDays, format, parseISO, startOfDay } from "date-fns";

export const toISODate = (d: Date) => format(d, "yyyy-MM-dd");
export const fromISODate = (s: string) => startOfDay(parseISO(s));
export const today = () => startOfDay(new Date());
/** The API only accepts check-in dates after today. */
export const firstBookableDay = () => addDays(today(), 1);
export const nightsBetween = (from: Date, to: Date) => differenceInCalendarDays(to, from);

/** "20 Dec" / "20 Dec 2026" */
export const shortDate = (s: string | Date, withYear = false) =>
  format(typeof s === "string" ? fromISODate(s) : s, withYear ? "d MMM yyyy" : "d MMM");

/** "20–23 Dec 2026", "30 Dec 2026 – 2 Jan 2027" */
export function formatStay(checkIn: string, checkOut: string) {
  const a = fromISODate(checkIn);
  const b = fromISODate(checkOut);
  if (a.getFullYear() !== b.getFullYear()) return `${format(a, "d MMM yyyy")} – ${format(b, "d MMM yyyy")}`;
  if (a.getMonth() !== b.getMonth()) return `${format(a, "d MMM")} – ${format(b, "d MMM yyyy")}`;
  return `${format(a, "d")}–${format(b, "d MMM yyyy")}`;
}
