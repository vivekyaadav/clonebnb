"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Modal } from "@/components/ui/Modal";
import { BalloonArt, BellArt, HouseArt } from "@/components/ui/Illustrations";

const CHOICES = [
  { id: "home", label: "Home", Art: HouseArt, href: "/host/listings/new" },
  { id: "experience", label: "Experience", Art: BalloonArt, href: "/experiences" },
  { id: "service", label: "Service", Art: BellArt, href: "/services" },
] as const;

/**
 * "What would you like to host?" (Airbnb's Become-a-host entry point). Pick a card, then
 * Next. Home opens the create-listing flow (which asks for login if needed); Experience
 * and Service lead to their "Coming soon" pages.
 */
export function HostTypeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [choice, setChoice] = useState<(typeof CHOICES)[number] | null>(null);
  const close = () => {
    setChoice(null);
    onClose();
  };
  return (
    <Modal open={open} onClose={close} title="What would you like to host?" size="lg">
      <div className="grid gap-4 p-6 sm:grid-cols-3 md:p-8">
        {CHOICES.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={choice?.id === c.id}
            onClick={() => setChoice(c)}
            className={`flex flex-col items-center justify-center gap-4 rounded-2xl border py-8 text-lg font-semibold transition sm:aspect-[3/4] ${
              choice?.id === c.id
                ? "border-zinc-900 ring-1 ring-zinc-900 dark:border-zinc-100 dark:ring-zinc-100"
                : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-700 dark:hover:border-zinc-500"
            }`}
          >
            <c.Art size={120} className="h-24 w-24 sm:h-32 sm:w-32" />
            {c.label}
          </button>
        ))}
      </div>
      <div className="flex justify-end border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
        <button
          type="button"
          disabled={!choice}
          onClick={() => {
            if (!choice) return;
            close();
            router.push(choice.href);
          }}
          className="rounded-lg bg-zinc-900 px-8 py-3 font-semibold text-white disabled:bg-zinc-200 disabled:text-zinc-400 dark:bg-zinc-100 dark:text-zinc-900 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
        >
          Next
        </button>
      </div>
    </Modal>
  );
}
