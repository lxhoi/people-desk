"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

interface ToastContextValue {
  notify: (message: string) => void;
  notifyAction: (message: string, actionLabel: string, action: () => void) => void;
}

const ToastContext = createContext<ToastContextValue>({ notify: () => {}, notifyAction: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
          },
        },
      })
  );
  const [toast, setToast] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<{ label: string; run: () => void } | null>(null);

  useEffect(() => {
    const closeOutsideDetails = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      const clickedDetails = target?.closest("details");
      document.querySelectorAll<HTMLDetailsElement>("details[open]").forEach((details) => {
        if (details !== clickedDetails && !details.contains(target)) details.open = false;
      });
    };
    document.addEventListener("pointerdown", closeOutsideDetails, true);
    return () => document.removeEventListener("pointerdown", closeOutsideDetails, true);
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
    setToastAction(null);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  const notifyAction = useCallback((message: string, actionLabel: string, action: () => void) => {
    setToast(message);
    setToastAction({ label: actionLabel, run: action });
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
      setToastAction(null);
    }, 5000);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ToastContext.Provider value={{ notify, notifyAction }}>
        {children}
        {toast ? (
          <div
            role="status"
            aria-live="polite"
            className="fixed left-1/2 top-4 z-[60] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-ds-base rounded-ds-xl border border-ds-primary-border bg-ds-bg-spotlight px-ds-base py-ds-sm text-ds-base font-medium text-white shadow-ds-secondary"
          >
            <span>{toast}</span>
            {toastAction ? <button type="button" className="min-h-ds-xl rounded-ds-base px-ds-xs font-bold underline underline-offset-2 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" onClick={() => { toastAction.run(); setToast(null); setToastAction(null); }}>{toastAction.label}</button> : null}
          </div>
        ) : null}
      </ToastContext.Provider>
    </QueryClientProvider>
  );
}
