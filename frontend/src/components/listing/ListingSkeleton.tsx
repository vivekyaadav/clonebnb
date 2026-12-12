export function ListingSkeleton() {
  return (
    <div className="mx-auto max-w-[1120px] animate-pulse px-6 pt-6 md:px-10 xl:px-0">
      <div className="mb-6 h-8 w-2/3 rounded bg-zinc-200 dark:bg-zinc-800" />
      <div className="h-[300px] rounded-xl bg-zinc-200 md:h-[420px] dark:bg-zinc-800" />
      <div className="mt-8 grid gap-24 lg:grid-cols-[1fr_372px]">
        <div className="space-y-3">
          <div className="h-6 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-4 w-1/3 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-4 w-1/4 rounded bg-zinc-200 dark:bg-zinc-800" />
        </div>
        <div className="hidden h-64 rounded-xl bg-zinc-200 lg:block dark:bg-zinc-800" />
      </div>
    </div>
  );
}
