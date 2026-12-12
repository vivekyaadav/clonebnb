"use client";

import { Bell, CircleUserRound, Heart, MessageSquare, Plane, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { NotificationPanel, UnreadBadge, useUnreadCount } from "@/components/notifications/NotificationBell";
import { Modal } from "@/components/ui/Modal";
import { useMe } from "@/lib/auth";

import { DemoLoginModal } from "./DemoLoginModal";
import { AccountMenuItems } from "./UserMenu";

/** Pages with their own fixed bottom bar (reserve / pay) hide the tab bar. */
const HIDDEN_ON = [/^\/rooms\//, /^\/book\//];

/**
 * Airbnb's mobile bottom navigation (< 768px). Slides away while scrolling down and
 * comes back on scroll up. Notifications and the account menu open as sheets.
 */
export function MobileTabBar() {
  const pathname = usePathname();
  const { data: me } = useMe();
  const unread = useUnreadCount(!!me);
  const [visible, setVisible] = useState(true);
  const [sheet, setSheet] = useState<"account" | "notifications" | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return; // ignore jitter
      setVisible(y < last || y < 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (HIDDEN_ON.some((re) => re.test(pathname))) return null;

  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const tab = (on: boolean) =>
    `relative flex flex-1 flex-col items-center gap-1 pt-2 text-[10px] font-medium ${
      on ? "text-brand" : "text-zinc-600 dark:text-zinc-400"
    }`;

  return (
    <>
      <nav
        aria-label="Main"
        className={`fixed inset-x-0 bottom-0 z-40 flex border-t border-zinc-200 bg-white pb-[max(0.5rem,env(safe-area-inset-bottom))] transition-transform duration-300 md:hidden dark:border-zinc-800 dark:bg-zinc-900 ${
          visible ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <Link href="/" className={tab(active("/"))}>
          <Search size={24} strokeWidth={active("/") ? 2.5 : 1.75} /> Explore
        </Link>
        <Link href="/wishlists" className={tab(active("/wishlists"))}>
          <Heart size={24} strokeWidth={active("/wishlists") ? 2.5 : 1.75} /> Wishlists
        </Link>
        <Link href="/trips" className={tab(active("/trips"))}>
          <Plane size={24} strokeWidth={active("/trips") ? 2.5 : 1.75} /> Trips
        </Link>
        {me ? (
          <button type="button" onClick={() => setSheet("notifications")} className={tab(sheet === "notifications")}>
            <span className="relative">
              <Bell size={24} strokeWidth={1.75} />
              {unread > 0 && <UnreadBadge count={unread} className="-right-2.5 -top-1.5" />}
            </span>
            Notifications
          </button>
        ) : (
          <Link href="/messages" className={tab(active("/messages"))}>
            <MessageSquare size={24} strokeWidth={active("/messages") ? 2.5 : 1.75} /> Messages
          </Link>
        )}
        <button
          type="button"
          onClick={() => (me ? setSheet("account") : setLoginOpen(true))}
          className={tab(sheet === "account" || active("/host"))}
        >
          <CircleUserRound size={24} strokeWidth={1.75} /> {me ? "Profile" : "Log in"}
        </button>
      </nav>

      <Modal open={sheet === "account"} onClose={() => setSheet(null)} title="Profile">
        <div className="py-2">
          <AccountMenuItems onDone={() => setSheet(null)} onLogin={() => setLoginOpen(true)} />
        </div>
      </Modal>
      <Modal open={sheet === "notifications"} onClose={() => setSheet(null)} title="Notifications">
        <NotificationPanel onNavigate={() => setSheet(null)} maxHeight="" />
      </Modal>
      <DemoLoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </>
  );
}
