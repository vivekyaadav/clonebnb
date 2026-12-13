"use client";

import { Check, Copy, Gift, House, UserPlus } from "lucide-react";
import { useRef, useState } from "react";

import { useToast } from "@/components/notifications/Toaster";
import { useMe } from "@/lib/auth";

const STEPS = [
  { Icon: UserPlus, title: "Share your link", text: "Send your personal link to someone who has a place to host." },
  { Icon: House, title: "They publish a home", text: "They sign up through your link and publish their first listing." },
  { Icon: Gift, title: "You get a reward", text: "Once they complete their first stay, you earn ₹2,500 in travel credit." },
];

/**
 * "Refer a host", like Airbnb's: a personal referral link plus how it works.
 * Demo only: the link carries the user's id but no rewards are tracked or paid.
 */
export function ReferHost() {
  const me = useMe().data;
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const link = me && typeof window !== "undefined" ? `${window.location.origin}/?ref=${me.id.slice(-8)}` : null;

  const input = useRef<HTMLInputElement>(null);
  const copy = async () => {
    if (!link) return;
    // The Clipboard API exists only on secure (HTTPS) pages; elsewhere select the text.
    if (!navigator.clipboard) {
      input.current?.select();
      toast.show({ title: "Link selected", body: "Press Ctrl+C (or ⌘C) to copy it." });
      return;
    }
    await navigator.clipboard.writeText(link);
    setCopied(true);
    toast.show({ title: "Link copied", body: "Share it with someone who'd be a great host." });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-[880px] px-6 py-12 md:py-16">
      <p className="text-sm font-semibold text-brand">Refer a host</p>
      <h1 className="mt-2 text-[32px] font-semibold leading-tight tracking-tight md:text-[44px]">
        Know someone with a great place? Earn ₹2,500 when they start hosting.
      </h1>
      <p className="mt-4 max-w-prose text-lg text-zinc-500 dark:text-zinc-400">
        Invite friends to host on clonebnb. When they welcome their first guests, you get travel credit for your next trip.
      </p>

      <div className="mt-10 rounded-2xl border border-zinc-200 p-6 shadow-[0_6px_16px_rgba(0,0,0,0.08)] dark:border-zinc-700">
        <p className="font-semibold">Your referral link</p>
        {link ? (
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input
              ref={input}
              readOnly
              value={link}
              aria-label="Your referral link"
              className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-4 py-3 text-sm dark:border-zinc-600 dark:bg-zinc-800"
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              onClick={copy}
              className="flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
            >
              {copied ? <Check size={18} /> : <Copy size={18} />} {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        ) : (
          <p className="mt-2 text-zinc-500 dark:text-zinc-400">Log in to get your personal link (menu at the top right).</p>
        )}
      </div>

      <h2 className="mt-14 text-[22px] font-semibold">How it works</h2>
      <ol className="mt-6 grid gap-8 md:grid-cols-3">
        {STEPS.map(({ Icon, title, text }, i) => (
          <li key={title}>
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800">
              <Icon size={22} />
            </span>
            <p className="mt-4 font-semibold">
              {i + 1}. {title}
            </p>
            <p className="mt-1 text-zinc-500 dark:text-zinc-400">{text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-12 text-sm text-zinc-500 dark:text-zinc-400">
        clonebnb is a demo project: referral links work, but no rewards are tracked or paid.
      </p>
    </div>
  );
}
