export function Footer() {
  const year = 2026;
  return (
    <footer className="mt-12 border-t border-zinc-200 bg-zinc-50">
      <div className="px-6 py-6 text-sm text-zinc-600 md:px-10 xl:px-20">
        <p>© {year} clonebnb · Privacy · Terms · Sitemap</p>
        <p className="mt-1">clonebnb — demo project, not affiliated with Airbnb</p>
      </div>
    </footer>
  );
}
