"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { createContext, useCallback, useContext, useState } from "react";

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
            className="fixed bottom-5 right-5 z-50 flex items-center gap-4 rounded-xl border border-[#d6cbf7] bg-[#29213d] px-4 py-2.5 text-sm font-medium text-white shadow-lg"
          >
            <span>{toast}</span>
            {toastAction ? <button type="button" className="min-h-8 rounded-md px-2 font-bold underline underline-offset-2 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" onClick={() => { toastAction.run(); setToast(null); setToastAction(null); }}>{toastAction.label}</button> : null}
          </div>
        ) : null}
      </ToastContext.Provider>
    </QueryClientProvider>
  );
}
