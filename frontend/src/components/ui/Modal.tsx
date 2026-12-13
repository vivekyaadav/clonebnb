"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";

type Props = {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  size?: "md" | "lg" | "full";
  /** No title bar: just a close button in the corner (the content carries its own heading). */
  bare?: boolean;
};

/** Centered dialog (full-screen on mobile). Closes on Escape and backdrop click; locks page scroll. */
export function Modal({ open, onClose, title, children, size = "md", bare = false }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  const width = { md: "md:max-w-xl", lg: "md:max-w-4xl", full: "md:max-w-none" }[size];
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center dark:bg-black/70" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`relative flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl md:h-auto md:max-h-[90vh] md:rounded-2xl ${width} ${size === "full" ? "md:h-full md:max-h-none md:rounded-none" : ""} dark:bg-zinc-900 dark:md:ring-1 dark:md:ring-zinc-800`}
      >
        {bare ? (
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute right-4 top-4 z-10 rounded-full p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X size={18} />
          </button>
        ) : (
        <div className="relative flex min-h-16 items-center justify-center border-b border-zinc-200 px-6 dark:border-zinc-800">
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute left-4 rounded-full p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X size={18} />
          </button>
          {title && <h2 className="text-base font-semibold">{title}</h2>}
        </div>
        )}
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
