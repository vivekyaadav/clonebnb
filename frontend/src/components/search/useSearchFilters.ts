"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

import { filtersToQuery, parseFilters, type SearchFilters } from "@/lib/search-api";

/** Current search filters from the URL, plus a setter that navigates to the explore page. */
export function useSearchFilters() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filters = useMemo(() => parseFilters(new URLSearchParams(sp.toString())), [sp]);

  const apply = useCallback(
    (next: SearchFilters, { replace = false } = {}) => {
      const q = filtersToQuery(next);
      const url = q ? `/?${q}` : "/";
      // Map moves replace history; explicit searches push (back button works).
      if (replace && pathname === "/") router.replace(url, { scroll: false });
      else router.push(url, { scroll: pathname !== "/" });
    },
    [router, pathname],
  );

  const update = useCallback(
    (patch: Partial<SearchFilters>, opts?: { replace?: boolean }) => apply({ ...filters, ...patch }, opts),
    [apply, filters],
  );

  return { filters, apply, update };
}
