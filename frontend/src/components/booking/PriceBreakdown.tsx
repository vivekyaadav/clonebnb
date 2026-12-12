import type { Quote } from "@/lib/api";
import { formatMoney, plural } from "@/lib/format";

/** "₹4,499 × 3 nights / Cleaning fee / clonebnb service fee / Taxes / Total" */
export function PriceBreakdown({ quote, totalLabel = "Total" }: { quote: Quote; totalLabel?: string }) {
  const rows: [string, number][] = [
    [`${formatMoney(quote.nightly_rate)} × ${plural(quote.nights, "night")}`, quote.subtotal],
    ...(quote.cleaning_fee ? ([["Cleaning fee", quote.cleaning_fee]] as [string, number][]) : []),
    ["clonebnb service fee", quote.service_fee],
    ["Taxes", quote.taxes],
  ];
  return (
    <div>
      <ul className="space-y-3">
        {rows.map(([label, amount]) => (
          <li key={label} className="flex justify-between text-zinc-700 dark:text-zinc-300">
            <span className="underline decoration-zinc-300 dark:decoration-zinc-600">{label}</span>
            <span>{formatMoney(amount)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex justify-between border-t border-zinc-200 pt-5 font-semibold dark:border-zinc-800">
        <span>{totalLabel}</span>
        <span>{formatMoney(quote.total)}</span>
      </div>
    </div>
  );
}
