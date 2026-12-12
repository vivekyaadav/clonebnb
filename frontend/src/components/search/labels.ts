import { formatStay } from "@/lib/dates";
import { plural } from "@/lib/format";
import type { SearchFilters } from "@/lib/search-api";

/** "18–20 Jan" style label for the compact pill (year dropped when it's this year). */
export function datesLabel(f: Pick<SearchFilters, "check_in" | "check_out">): string | null {
  if (!f.check_in || !f.check_out) return null;
  const label = formatStay(f.check_in, f.check_out);
  const year = String(new Date().getFullYear());
  return label.replaceAll(` ${year}`, "");
}

/** "3 guests, 1 infant" */
export function guestsLabel(f: Pick<SearchFilters, "adults" | "children" | "infants" | "pets">): string | null {
  const guests = f.adults + f.children;
  if (!guests) return null;
  const parts = [plural(guests, "guest")];
  if (f.infants) parts.push(plural(f.infants, "infant"));
  if (f.pets) parts.push(plural(f.pets, "pet"));
  return parts.join(", ");
}
