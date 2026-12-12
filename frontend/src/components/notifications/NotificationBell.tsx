"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { social, timeAgo, type Notification, type NotificationPage } from "@/lib/social-api";

import { NOTIFICATIONS_KEY, useNotifications } from "./useNotifications";

/** Header bell: unread badge + dropdown list; live via SSE (see useNotifications).
 *  It stays mounted (CSS-hidden) on mobile so the stream and toasts keep working;
 *  the mobile tab bar shows the same list in a sheet. */
export function NotificationBell() {
  const notifications = useNotifications(true);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const unread = notifications.data?.unread_count ?? 0;
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        className="relative rounded-full p-3 hover:bg-zinc-100 dark:hover:bg-zinc-800"
      >
        <Bell size={18} />
        {unread > 0 && <UnreadBadge count={unread} className="right-1.5 top-1.5" />}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(380px,calc(100vw-2rem))] overflow-hidden rounded-xl bg-white shadow-[0_2px_16px_rgba(0,0,0,0.12)] dark:bg-zinc-900 dark:shadow-black/40 dark:ring-1 dark:ring-zinc-800">
          <NotificationPanel onNavigate={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

export function UnreadBadge({ count, className = "" }: { count: number; className?: string }) {
  return (
    <span
      className={`absolute flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-zinc-900 ${className}`}
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}

/** Unread count from the shared cache (no extra request or stream). */
export function useUnreadCount(enabled: boolean) {
  const q = useQuery({ queryKey: NOTIFICATIONS_KEY, queryFn: () => social.notifications(), enabled, staleTime: Infinity });
  return q.data?.unread_count ?? 0;
}

/** Header + list of notifications; marks read on click and navigates to the link. */
export function NotificationPanel({ onNavigate, maxHeight = "max-h-[420px]" }: { onNavigate: () => void; maxHeight?: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const notifications = useQuery({ queryKey: NOTIFICATIONS_KEY, queryFn: () => social.notifications(), staleTime: 30_000 });

  // Optimistic: flip read_at locally, then tell the server.
  const markLocal = (pred: (n: Notification) => boolean) =>
    qc.setQueryData<NotificationPage>(NOTIFICATIONS_KEY, (page) => {
      if (!page) return page;
      const now = new Date().toISOString();
      let changed = 0;
      const items = page.items.map((n) => {
        if (n.read_at || !pred(n)) return n;
        changed += 1;
        return { ...n, read_at: now };
      });
      return { ...page, items, unread_count: Math.max(0, page.unread_count - changed) };
    });
  const markRead = useMutation({
    mutationFn: social.markRead,
    onMutate: (id) => markLocal((n) => n.id === id),
    onError: () => qc.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });
  const markAll = useMutation({
    mutationFn: social.markAllRead,
    onMutate: () => markLocal(() => true),
    onError: () => qc.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });

  const page = notifications.data;
  const unread = page?.unread_count ?? 0;

  const openItem = (n: Notification) => {
    if (!n.read_at) markRead.mutate(n.id);
    onNavigate();
    if (n.link) router.push(n.link);
  };

  return (
        <>
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <h2 className="font-semibold">Notifications</h2>
            {unread > 0 && (
              <button onClick={() => markAll.mutate()} className="text-sm font-semibold underline">
                Mark all as read
              </button>
            )}
          </div>
          <div className={`${maxHeight} overflow-y-auto`}>
            {notifications.isPending ? (
              <div className="space-y-3 p-4">
                {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />)}
              </div>
            ) : notifications.isError ? (
              <p className="p-6 text-center text-sm text-zinc-500 dark:text-zinc-400">Couldn&apos;t load notifications.</p>
            ) : page && page.items.length === 0 ? (
              <div className="p-8 text-center">
                <p className="font-semibold">No notifications yet</p>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Booking updates and reviews will show up here.</p>
              </div>
            ) : (
              <ul>
                {page?.items.map((n) => (
                  <li key={n.id}>
                    <button onClick={() => openItem(n)} className="flex w-full gap-3 px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-brand"}`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm ${n.read_at ? "" : "font-semibold"}`}>{n.title}</span>
                        <span className="block text-sm text-zinc-600 dark:text-zinc-400">{n.body}</span>
                        <span className="mt-0.5 block text-xs text-zinc-500 dark:text-zinc-400">{timeAgo(n.created_at)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
  );
}
