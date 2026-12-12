"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { api } from "./api";

const noop = () => () => {};

/**
 * False while React hydrates server HTML, true afterwards. (During hydration React
 * uses the server snapshot, so the first client render matches the server.)
 */
export function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}

/**
 * Current user from the HttpOnly auth cookie (null when logged out).
 *
 * The server never knows the user, so it renders the "pending" state. Suspense
 * boundaries hydrate later than the header, and by then the shared query cache may
 * already hold the user, which would make the client's first render differ from the
 * server HTML (a hydration mismatch). So until this component has hydrated we
 * always report "pending".
 */
export function useMe() {
  const hydrated = useHydrated();
  const q = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 5 * 60_000 });
  return hydrated ? q : { ...q, data: undefined, isPending: true as const };
}

export function useDemoLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.demoLogin,
    onSuccess: ({ user }) => qc.setQueryData(["me"], user),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      qc.setQueryData(["me"], null);
      qc.invalidateQueries();
    },
  });
}
