"use client";

import { CircleHelp, Gift, Globe, Heart, LogOut, Luggage, Menu, MessageSquare, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Avatar } from "@/components/ui/Avatar";
import { HouseArt } from "@/components/ui/Illustrations";
import { useLogout, useMe } from "@/lib/auth";

import { DemoLoginModal } from "./DemoLoginModal";
import { HostTypeModal } from "./HostTypeModal";
import { LanguageModal } from "./LanguageModal";
import { ThemeSwitch } from "./ThemeToggle";

export type MenuDialog = "login" | "host" | "language" | null;

const ITEM = "flex w-full items-center gap-3 px-6 py-3 text-left text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800";
const RULE = "mx-6 my-2 border-zinc-200 dark:border-zinc-800";

/**
 * Account menu entries in Airbnb's order, shared by the desktop dropdown and the mobile
 * "Profile" sheet. `onDone` closes the surrounding menu; `onOpen` opens one of the
 * dialogs, which live in the parent so they survive the menu closing.
 */
export function AccountMenuItems({ onDone, onOpen }: { onDone: () => void; onOpen: (d: MenuDialog) => void }) {
  const { data: me } = useMe();
  const logout = useLogout();
  const open = (d: MenuDialog) => () => {
    onOpen(d);
    onDone();
  };
  return (
    <>
      {me && (
        <>
          <Link href="/wishlists" className={ITEM} onClick={onDone}><Heart size={18} /> Wishlists</Link>
          <Link href="/trips" className={ITEM} onClick={onDone}><Luggage size={18} /> Trips</Link>
          <Link href="/messages" className={ITEM} onClick={onDone}><MessageSquare size={18} /> Messages</Link>
          <hr className={RULE} />
        </>
      )}
      <button type="button" className={ITEM} onClick={open("language")}><Globe size={18} /> Languages &amp; currency</button>
      <Link href="/help" className={ITEM} onClick={onDone}><CircleHelp size={18} /> Help Centre</Link>
      <hr className={RULE} />
      {me?.is_host ? (
        <Link href="/host" className={`${ITEM} font-medium`} onClick={onDone}>Switch to hosting</Link>
      ) : (
        <button type="button" onClick={open("host")} className="flex w-full items-center gap-3 px-6 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Become a host</span>
            <span className="mt-0.5 block text-xs leading-4 text-zinc-500 dark:text-zinc-400">It&apos;s easy to start hosting and earn extra income.</span>
          </span>
          <HouseArt size={44} className="shrink-0" />
        </button>
      )}
      <Link href="/refer" className={ITEM} onClick={onDone}><Gift size={18} /> Refer a host</Link>
      <Link href="/cohosts" className={ITEM} onClick={onDone}><UsersRound size={18} /> Find a co-host</Link>
      <hr className={RULE} />
      <div className="flex items-center justify-between gap-4 px-6 py-2 text-sm">
        <span>Appearance</span>
        <span className="w-28">
          <ThemeSwitch />
        </span>
      </div>
      <hr className={RULE} />
      {me ? (
        <button type="button" className={ITEM} onClick={() => { logout.mutate(); onDone(); }}><LogOut size={18} /> Log out</button>
      ) : (
        <button type="button" className={ITEM} onClick={open("login")}>Log in or sign up</button>
      )}
    </>
  );
}

/** The dialogs the account menu can open (one at a time). */
export function MenuDialogs({ dialog, onClose }: { dialog: MenuDialog; onClose: () => void }) {
  return (
    <>
      <DemoLoginModal open={dialog === "login"} onClose={onClose} />
      <HostTypeModal open={dialog === "host"} onClose={onClose} />
      <LanguageModal open={dialog === "language"} onClose={onClose} />
    </>
  );
}

const ROUND = "flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700";

/**
 * Right side of the desktop header, like Airbnb's: "Become a host" (opens the host-type
 * picker) or "Switch to hosting", then a round profile button and a round menu button.
 * Logged out, the profile button opens the login; logged in, both open the menu.
 */
export function UserMenu() {
  const { data: me } = useMe();
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<MenuDialog>(null);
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

  const hostLink = "hidden rounded-full px-4 py-3 text-sm font-medium hover:bg-zinc-100 min-[950px]:block dark:hover:bg-zinc-800";
  return (
    <div className="flex items-center gap-2">
      {me?.is_host ? (
        <Link href="/host" className={hostLink}>Switch to hosting</Link>
      ) : (
        <button type="button" onClick={() => setDialog("host")} className={hostLink}>Become a host</button>
      )}
      {me && <NotificationBell />}
      <div className="relative flex items-center gap-2" ref={ref}>
        <button
          type="button"
          onClick={() => (me ? setOpen((o) => !o) : setDialog("login"))}
          aria-label={me ? `Account: ${me.name}` : "Log in or sign up"}
          className={`${ROUND} hidden min-[950px]:flex`}
        >
          {me ? <Avatar id={me.id} name={me.name} size={32} /> : <UserRound size={20} />}
        </button>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label="Main menu" aria-expanded={open} className={ROUND}>
          <Menu size={18} strokeWidth={2.25} />
        </button>
        {open && (
          <div className="absolute right-0 top-full z-40 mt-2 w-[280px] overflow-hidden rounded-2xl bg-white py-2 shadow-[0_2px_16px_rgba(0,0,0,0.12)] dark:bg-zinc-900 dark:shadow-black/40 dark:ring-1 dark:ring-zinc-800">
            <AccountMenuItems onDone={() => setOpen(false)} onOpen={setDialog} />
          </div>
        )}
      </div>
      <MenuDialogs dialog={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}
