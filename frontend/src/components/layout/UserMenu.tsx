"use client";

import { Globe, Menu, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Avatar } from "@/components/ui/Avatar";
import { useLogout, useMe } from "@/lib/auth";

import { DemoLoginModal } from "./DemoLoginModal";

export function UserMenu() {
  const { data: me } = useMe();
  const logout = useLogout();
  const [open, setOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const item = "block w-full px-4 py-3 text-left text-sm hover:bg-zinc-50";
  return (
    <div className="flex items-center gap-1">
      <Link href="/host" className="hidden rounded-full px-4 py-3 text-sm font-medium hover:bg-zinc-100 lg:block">
        clonebnb your home
      </Link>
      <button aria-label="Language" className="hidden rounded-full p-3 hover:bg-zinc-100 md:block">
        <Globe size={18} />
      </button>
      {me && <NotificationBell />}
      <div className="relative" ref={ref}>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-label="Main menu"
          aria-expanded={open}
          className="flex items-center gap-3 rounded-full border border-zinc-200 py-1.5 pl-3.5 pr-1.5 transition-shadow hover:shadow-md"
        >
          <Menu size={16} strokeWidth={2.5} />
          {me ? (
            <Avatar id={me.id} name={me.name} size={30} />
          ) : (
            <UserRound size={30} className="rounded-full bg-zinc-500 p-1 text-white" />
          )}
        </button>
        {open && (
          <div className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-xl bg-white py-2 shadow-[0_2px_16px_rgba(0,0,0,0.12)]">
            {me ? (
              <>
                <p className="px-4 py-2 text-sm font-semibold">{me.name}</p>
                <Link href="/trips" className={item} onClick={() => setOpen(false)}>Trips</Link>
                <Link href="/wishlists" className={item} onClick={() => setOpen(false)}>Wishlists</Link>
                {me.is_host && (
                  <Link href="/host" className={item} onClick={() => setOpen(false)}>Manage listings</Link>
                )}
                <hr className="my-2 border-zinc-200" />
                <button className={item} onClick={() => { logout.mutate(); setOpen(false); }}>
                  Log out
                </button>
              </>
            ) : (
              <>
                <button className={`${item} font-semibold`} onClick={() => { setLoginOpen(true); setOpen(false); }}>
                  Log in
                </button>
                <button className={item} onClick={() => { setLoginOpen(true); setOpen(false); }}>
                  Sign up
                </button>
              </>
            )}
          </div>
        )}
      </div>
      <DemoLoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </div>
  );
}
