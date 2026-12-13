"use client";

import { Globe, Menu, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Avatar } from "@/components/ui/Avatar";
import { useLogout, useMe } from "@/lib/auth";

import { DemoLoginModal } from "./DemoLoginModal";
import { ThemeSwitch } from "./ThemeToggle";

const ITEM = "block w-full px-4 py-3 text-left text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800";

/**
 * Account menu entries, shared by the desktop dropdown and the mobile "Profile" sheet.
 * `onDone` closes the surrounding menu; `onLogin` opens the demo login.
 */
export function AccountMenuItems({ onDone, onLogin }: { onDone: () => void; onLogin: () => void }) {
  const { data: me } = useMe();
  const logout = useLogout();
  return (
    <>
      {me ? (
        <>
          <p className="px-4 py-2 text-sm font-semibold">{me.name}</p>
          <Link href="/trips" className={ITEM} onClick={onDone}>Trips</Link>
          <Link href="/wishlists" className={ITEM} onClick={onDone}>Wishlists</Link>
          {me.is_host && (
            <Link href="/host" className={ITEM} onClick={onDone}>Manage listings</Link>
          )}
          <Link href="/messages" className={ITEM} onClick={onDone}>Messages</Link>
        </>
      ) : (
        <>
          <button className={`${ITEM} font-semibold`} onClick={() => { onLogin(); onDone(); }}>Log in</button>
          <button className={ITEM} onClick={() => { onLogin(); onDone(); }}>Sign up</button>
        </>
      )}
      <hr className="my-2 border-zinc-200 dark:border-zinc-800" />
      <Link href="/host" className={ITEM} onClick={onDone}>{me?.is_host ? "Switch to hosting" : "Become a host"}</Link>
      <div className="flex items-center justify-between gap-4 px-4 py-2 text-sm">
        <span>Appearance</span>
        <span className="w-32">
          <ThemeSwitch />
        </span>
      </div>
      {me && (
        <>
          <hr className="my-2 border-zinc-200 dark:border-zinc-800" />
          <button className={ITEM} onClick={() => { logout.mutate(); onDone(); }}>Log out</button>
        </>
      )}
    </>
  );
}

export function UserMenu() {
  const { data: me } = useMe();
  const [open, setOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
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

  return (
    <div className="flex items-center gap-1">
      <Link
        href="/host"
        className="hidden rounded-full px-4 py-3 text-sm font-medium hover:bg-zinc-100 min-[950px]:block dark:hover:bg-zinc-800"
      >
        {me?.is_host ? "Switch to hosting" : "Become a host"}
      </Link>
      <button aria-label="Language and currency" title="English (IN) · ₹ INR" className="hidden rounded-full p-3 hover:bg-zinc-100 min-[950px]:block dark:hover:bg-zinc-800">
        <Globe size={18} />
      </button>
      {me && <NotificationBell />}
      <div className="relative" ref={ref}>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-label="Main menu"
          aria-expanded={open}
          className="flex items-center gap-3 rounded-full border border-zinc-200 py-1.5 pl-3.5 pr-1.5 transition-shadow hover:shadow-md dark:border-zinc-700 dark:hover:shadow-black/50"
        >
          <Menu size={16} strokeWidth={2.5} />
          {me ? (
            <Avatar id={me.id} name={me.name} size={30} />
          ) : (
            <UserRound size={30} className="rounded-full bg-zinc-500 p-1 text-white" />
          )}
        </button>
        {open && (
          <div className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-xl bg-white py-2 shadow-[0_2px_16px_rgba(0,0,0,0.12)] dark:bg-zinc-900 dark:shadow-black/40 dark:ring-1 dark:ring-zinc-800">
            <AccountMenuItems onDone={() => setOpen(false)} onLogin={() => setLoginOpen(true)} />
          </div>
        )}
      </div>
      <DemoLoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </div>
  );
}
