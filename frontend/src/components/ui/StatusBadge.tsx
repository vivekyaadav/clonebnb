const STYLES: Record<string, string> = {
  published: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  confirmed: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  draft: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  pending: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  completed: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  archived: "bg-zinc-100 text-zinc-500 dark:text-zinc-400 dark:bg-zinc-800",
  cancelled: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STYLES[status] ?? STYLES.archived}`}>
      {status}
    </span>
  );
}
