"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { Modal } from "@/components/ui/Modal";

export function Description({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="py-8">
      <p className="line-clamp-6 whitespace-pre-line leading-6">{text}</p>
      <button onClick={() => setOpen(true)} className="mt-4 flex items-center gap-1 font-semibold underline">
        Show more <ChevronRight size={16} />
      </button>
      <Modal open={open} onClose={() => setOpen(false)}>
        <div className="p-6">
          <h2 className="mb-6 text-[26px] font-semibold">About this space</h2>
          <p className="whitespace-pre-line leading-6">{text}</p>
        </div>
      </Modal>
    </section>
  );
}
