"use client";

import { useState } from "react";

import { DemoLoginModal } from "@/components/layout/DemoLoginModal";

export function LoginPrompt({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="py-24">
      <h2 className="text-[22px] font-semibold">{title}</h2>
      <p className="mt-2 text-zinc-500">{text}</p>
      <button onClick={() => setOpen(true)} className="mt-6 rounded-lg bg-brand px-6 py-3 font-semibold text-white">
        Log in
      </button>
      <DemoLoginModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
