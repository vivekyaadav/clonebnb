"use client";

import { Modal } from "./Modal";

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  busy,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="p-6">
        <div className="leading-6 text-zinc-700 dark:text-zinc-300">{message}</div>
        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        <div className="mt-8 flex justify-between">
          <button onClick={onClose} className="rounded-lg px-4 py-3 font-semibold underline hover:bg-zinc-100 dark:hover:bg-zinc-800">
            Keep it
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white hover:bg-black disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
