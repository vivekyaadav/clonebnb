"use client";

import { useQuery } from "@tanstack/react-query";

import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { api, type UserPublic } from "@/lib/api";
import { useDemoLogin } from "@/lib/auth";

/** Auth is mocked: pick any seeded user to log in as (hosts can also manage listings). */
export function DemoLoginModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const users = useQuery({ queryKey: ["demo-users"], queryFn: api.demoUsers, enabled: open });
  const login = useDemoLogin();

  const pick = (u: UserPublic) => login.mutate(u.id, { onSuccess: onClose });
  const hosts = users.data?.filter((u) => u.is_host) ?? [];
  const guests = users.data?.filter((u) => !u.is_host) ?? [];

  return (
    <Modal open={open} onClose={onClose} title="Log in or sign up">
      <div className="p-6">
        <h3 className="text-[22px] font-semibold">Welcome to clonebnb</h3>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          This is a demo: choose an account to continue. No password needed.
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
