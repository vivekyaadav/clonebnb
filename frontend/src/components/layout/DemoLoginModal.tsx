"use client";

import { useQuery } from "@tanstack/react-query";

import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { api, type UserPublic } from "@/lib/api";
import { useDemoLogin } from "@/lib/auth";

/** Google's multi-colour "G" mark, as Google's sign-in branding guidelines require. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/**
 * "Log in or sign up". Continue with Google is a real OAuth sign-in (full-page
 * redirect, handled by the property service); the demo accounts below are seeded
 * users anyone can try without an account.
 */
export function DemoLoginModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const users = useQuery({ queryKey: ["demo-users"], queryFn: api.demoUsers, enabled: open });
  const providers = useQuery({ queryKey: ["auth-providers"], queryFn: api.authProviders, enabled: open, staleTime: Infinity });
  const googleHref = () =>
    `/api/property/auth/google/start?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
  const login = useDemoLogin();

  const pick = (u: UserPublic) => login.mutate(u.id, { onSuccess: onClose });
  const hosts = users.data?.filter((u) => u.is_host) ?? [];
  const guests = users.data?.filter((u) => !u.is_host) ?? [];

  return (
    <Modal open={open} onClose={onClose} title="Log in or sign up" bare>
      <div className="px-6 pb-8 pt-10 md:px-10">
        <div className="flex flex-col items-center text-brand">
          <svg viewBox="0 0 32 32" width="44" height="44" aria-hidden>
            <rect width="32" height="32" rx="8" fill="currentColor" />
            <path d="M21 11.5a6 6 0 1 0 0 9" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
          </svg>
          <h3 className="mt-4 text-[26px] font-semibold text-zinc-900 dark:text-zinc-100">Log in or sign up</h3>
        </div>
        {providers.data?.google && (
          <>
            <button
              type="button"
              onClick={() => window.location.assign(googleHref())}
              className="mt-8 flex h-14 w-full items-center rounded-xl border border-zinc-300 px-5 text-base font-medium transition hover:border-zinc-900 hover:bg-zinc-50 dark:border-zinc-600 dark:hover:border-zinc-100 dark:hover:bg-zinc-800"
            >
              <GoogleMark />
              <span className="flex-1 text-center">Continue with Google</span>
              <span className="w-5" />
            </button>
            <div className="my-6 flex items-center gap-4 text-sm text-zinc-500 dark:text-zinc-400">
              <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
              or
              <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
            </div>
          </>
        )}
        <p className={`text-center text-sm text-zinc-500 dark:text-zinc-400 ${providers.data?.google ? "" : "mt-6"}`}>
          Try a demo account: no password needed. Hosts can also manage listings.
        </p>
        {users.isLoading && <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">Loading accounts…</p>}
        {login.isError && <p className="mt-4 text-sm text-red-600">Login failed, please try again.</p>}
        {[
          { label: "Hosts", list: hosts },
          { label: "Guests", list: guests },
        ].map(({ label, list }) =>
          list.length ? (
            <section key={label} className="mt-6">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{label}</h4>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {list.map((u) => (
                  <li key={u.id}>
                    <button
                      onClick={() => pick(u)}
                      disabled={login.isPending}
                      className="flex w-full items-center gap-3 rounded-xl border border-zinc-200 p-3 text-left hover:border-zinc-900 disabled:opacity-50 dark:hover:border-zinc-100 dark:border-zinc-800"
                    >
                      <Avatar id={u.id} name={u.name} size={36} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{u.name}</span>
                        <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                          {u.is_superhost ? "Superhost" : u.is_host ? "Host" : "Guest"}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null,
        )}
      </div>
    </Modal>
  );
}
