"use client";

import { Bell, CircleUserRound, Heart, Luggage, MessageSquare, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { NotificationPanel, useUnreadCount } from "@/components/notifications/NotificationBell";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { useMe } from "@/lib/auth";

import { AccountMenuItems, MenuDialogs, type MenuDialog } from "./UserMenu";

/** Pages with their own fixed bottom bar (reserve / pay) hide the tab bar. */
const HIDDEN_ON = [/^\/rooms\//, /^\/book\//];

/**
 * Airbnb's mobile bottom navigation (< 768px): Explore · Wishlists · Log in when logged
 * out; Explore · Wishlists · Trips · Messages · Profile (the member's picture) when logged
 * in. Slides away while scrolling down and comes back on scroll up. The Profile sheet
 * holds the account menu, with Notifications first; a red dot on Profile flags unread ones.
 */
export function MobileTabBar() {
  const pathname = usePathname();
  const { data: me } = useMe();
  const unread = useUnreadCount(!!me);
  const [visible, setVisible] = useState(true);
  const [sheet, setSheet] = useState<"account" | "notifications" | null>(null);
  const [dialog, setDialog] = useState<MenuDialog>(null);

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
  // Airbnb: active tab = brand-red icon + label; the rest grey. Thin outline icons.
  const tab = (on: boolean) =>
    `relative flex min-w-[64px] flex-col items-center gap-1 px-1 pt-2.5 text-[10px] leading-3 ${
      on ? "font-semibold text-brand" : "font-medium text-zinc-500 dark:text-zinc-400"
    }`;
  const icon = { size: 24, strokeWidth: 1.6 } as const;
  const profileOn = sheet === "account" || active("/host");

  return (
    <>
      <nav
        aria-label="Main"
        className={`fixed inset-x-0 bottom-0 z-40 flex h-[calc(64px+env(safe-area-inset-bottom))] items-start border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] transition-transform duration-300 md:hidden dark:border-zinc-800 dark:bg-zinc-900 ${
          me ? "justify-around px-2" : "justify-center gap-10"
        } ${visible ? "translate-y-0" : "translate-y-full"}`}
      >
        <Link href="/" className={tab(active("/") || active("/all") || active("/experiences") || active("/services"))}>
          <Search {...icon} /> Explore
        </Link>
        <Link href="/wishlists" className={tab(active("/wishlists"))}>
          <Heart {...icon} /> Wishlists
        </Link>
        {me ? (
          <>
            <Link href="/trips" className={tab(active("/trips"))}>
              <Luggage {...icon} /> Trips
            </Link>
            <Link href="/messages" className={tab(active("/messages"))}>
              <MessageSquare {...icon} /> Messages
            </Link>
            <button type="button" onClick={() => setSheet("account")} className={tab(profileOn)} aria-label={unread ? `Profile, ${unread} unread notifications` : "Profile"}>
              {/* Airbnb shows the member's own picture here */}
              <span className={`relative rounded-full ${profileOn ? "ring-2 ring-brand ring-offset-1 dark:ring-offset-zinc-900" : ""}`}>
                <Avatar id={me.id} name={me.name} size={24} />
                {unread > 0 && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand dark:border-zinc-900" />}
              </span>
              Profile
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setDialog("login")} className={tab(false)}>
            <CircleUserRound {...icon} /> Log in
          </button>
        )}
      </nav>

      <Modal open={sheet === "account"} onClose={() => setSheet(null)} title="Profile">
        <div className="py-2">
          <button
            type="button"
            onClick={() => setSheet("notifications")}
            className="flex w-full items-center gap-3 px-6 py-3 text-left text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800"
          >
            <Bell size={18} /> <span className="flex-1">Notifications</span>
            {unread > 0 && (
              <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">{unread > 9 ? "9+" : unread}</span>
            )}
          </button>
          <AccountMenuItems onDone={() => setSheet(null)} onOpen={setDialog} />
        </div>
      </Modal>
      <Modal open={sheet === "notifications"} onClose={() => setSheet(null)} title="Notifications">
        <NotificationPanel onNavigate={() => setSheet(null)} maxHeight="" />
      </Modal>
      <MenuDialogs dialog={dialog} onClose={() => setDialog(null)} />
    </>
  );
}
