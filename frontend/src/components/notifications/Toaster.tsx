"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useHydrated } from "@/lib/auth";

type Toast = { id: number; title: string; body?: string; href?: string | null };
type ToastApi = { show: (t: Omit<Toast, "id">) => void };

const ToastContext = createContext<ToastApi>({ show: () => {} });

/** Show a short-lived toast: `useToast().show({ title, body, href })`. */
export const useToast = () => useContext(ToastContext);

const DISMISS_MS = 5000;

/** Tiny in-house toast system: a context to push toasts and a portal stack that renders them. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const show = useCallback((t: Omit<Toast, "id">) => {
    const id = nextId.current++;
    setToasts((ts) => [...ts.slice(-2), { ...t, id }]); // keep at most 3 on screen
  }, []);
  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function ToastStack({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  // Portals need document: render nothing on the server or while hydrating.
  const hydrated = useHydrated();
  if (!hydrated) return null;
  return createPortal(
    <div aria-live="polite" className="pointer-events-none fixed bottom-24 left-4 right-4 z-[60] flex flex-col gap-3 md:bottom-6 md:left-6 md:right-auto md:w-[360px]">
      {toasts.map((t) => (
        <ToastCard key={t.id} toast={t} onDismiss={() => onDismiss(t.id)} />
      ))}
    </div>,
    document.body,
  );
}

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, DISMISS_MS);
    return () => clearTimeout(timer);
  }, [onDismiss]);
  const content = (
    <>
      <p className="font-semibold">{toast.title}</p>
      {toast.body && <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">{toast.body}</p>}
    </>
  );
  return (
    <div role="status" className="pointer-events-auto relative rounded-xl bg-white p-4 pr-10 shadow-[0_6px_24px_rgba(0,0,0,0.18)] ring-1 ring-black/5 dark:bg-zinc-900 dark:ring-zinc-800 dark:shadow-black/50">
      {toast.href ? (
        <Link href={toast.href} onClick={onDismiss} className="block">
          {content}
        </Link>
      ) : (
        content
      )}
      <button onClick={onDismiss} aria-label="Dismiss" className="absolute right-2 top-2 rounded-full p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800">
        <X size={14} />
      </button>
    </div>
  );
}
