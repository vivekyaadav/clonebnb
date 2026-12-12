const STYLES: Record<string, string> = {
  published: "bg-emerald-50 text-emerald-700",
  confirmed: "bg-emerald-50 text-emerald-700",
  draft: "bg-amber-50 text-amber-800",
  pending: "bg-amber-50 text-amber-800",
  completed: "bg-zinc-100 text-zinc-700",
  archived: "bg-zinc-100 text-zinc-500",
  cancelled: "bg-red-50 text-red-700",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STYLES[status] ?? STYLES.archived}`}>
      {status}
    </span>
  );
}
