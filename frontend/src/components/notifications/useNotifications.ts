"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { social, type Notification, type NotificationPage } from "@/lib/social-api";

import { useToast } from "./Toaster";

export const NOTIFICATIONS_KEY = ["notifications"] as const;

/** After this many stream errors without a successful message we fall back to polling. */
const MAX_STREAM_ERRORS = 3;
const POLL_MS = 60_000;

/**
 * The user's notifications, kept live by Server-Sent Events.
 *
 * - First page comes from GET /api/notifications.
 * - EventSource('/api/notifications/stream') pushes each new notification; we prepend it
 *   to the cached page, bump the unread count and show a toast. EventSource reconnects
 *   by itself; it is closed when the user logs out (enabled -> false) or the page unmounts.
 * - If the stream keeps failing (e.g. a proxy buffers it), poll every 60 s instead.
 */
export function useNotifications(enabled: boolean) {
  const qc = useQueryClient();
  const toast = useToast();
  const [streamBroken, setStreamBroken] = useState(false);

  const query = useQuery({
    queryKey: NOTIFICATIONS_KEY,
    queryFn: () => social.notifications(),
    enabled,
    refetchInterval: enabled && streamBroken ? POLL_MS : false,
  });

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;
    const es = new EventSource("/api/notifications/stream");
    let errors = 0;
    es.onopen = () => {
      errors = 0;
      setStreamBroken(false);
    };
    es.onerror = () => {
      errors += 1;
      if (errors >= MAX_STREAM_ERRORS) setStreamBroken(true);
    };
    es.addEventListener("notification", (ev) => {
      let n: Notification;
      try {
        n = JSON.parse((ev as MessageEvent<string>).data);
      } catch {
        return;
      }
      qc.setQueryData<NotificationPage>(NOTIFICATIONS_KEY, (page) => {
        if (!page) return page;
        if (page.items.some((x) => x.id === n.id)) return page; // already have it (refetch raced)
        return { ...page, items: [n, ...page.items], unread_count: page.unread_count + (n.read_at ? 0 : 1) };
      });
      toast.show({ title: n.title, body: n.body, href: n.link });
      // A booking/review notification usually means other data changed too.
      if (n.type.startsWith("booking")) {
        qc.invalidateQueries({ queryKey: ["trips"] });
        qc.invalidateQueries({ queryKey: ["host-bookings"] });
      }
      if (n.type.startsWith("review")) qc.invalidateQueries({ queryKey: ["pending-reviews"] });
    });
    return () => es.close();
  }, [enabled, qc, toast]);

  return query;
}
