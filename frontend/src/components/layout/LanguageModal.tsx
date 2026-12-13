"use client";

import { Check } from "lucide-react";

import { Modal } from "@/components/ui/Modal";

/**
 * "Languages & currency". The demo is English-only and prices are in rupees, so this only
 * shows the active choice (as Airbnb's dialog would, with one option).
 */
export function LanguageModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const option = (title: string, sub: string) => (
    <div className="flex w-56 items-center justify-between rounded-lg border border-zinc-900 px-4 py-3 dark:border-zinc-100">
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-sm text-zinc-500 dark:text-zinc-400">{sub}</span>
      </span>
      <Check size={16} />
    </div>
  );
  return (
    <Modal open={open} onClose={onClose} title="Languages & currency">
      <div className="space-y-8 p-6">
        <section>
          <h3 className="mb-4 text-[22px] font-semibold">Language and region</h3>
          {option("English", "India")}
        </section>
        <section>
          <h3 className="mb-4 text-[22px] font-semibold">Currency</h3>
          {option("Indian rupee", "INR – ₹")}
        </section>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">More languages and currencies are coming soon to clonebnb.</p>
      </div>
    </Modal>
  );
}
