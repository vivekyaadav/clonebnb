"use client";

import { LogIn } from "lucide-react";
import { useState } from "react";

import { DemoLoginModal } from "@/components/layout/DemoLoginModal";

export function LoginPrompt({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="py-16 md:py-24">
      <LogIn className="h-10 w-10 text-brand" strokeWidth={1.5} aria-hidden />
      <h2 className="mt-4 text-[22px] font-semibold">{title}</h2>
      <p className="mt-2 text-zinc-500 dark:text-zinc-400">{text}</p>
      <button onClick={() => setOpen(true)} className="mt-6 rounded-lg bg-brand px-6 py-3 font-semibold text-white hover:brightness-95">
        Log in
      </button>
      <DemoLoginModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
