"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

import { cn } from "@/lib/utils";

type ToastType = "success" | "error" | "info";

type ToastOptions = {
  title: string;
  description?: string;
  type?: ToastType;
  durationMs?: number;
};

type ToastItem = Required<Pick<ToastOptions, "title" | "type">> &
  Pick<ToastOptions, "description"> & {
    id: number;
    durationMs: number;
  };

type ToastContextValue = {
  showToast: (toast: ToastOptions) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

function toastIcon(type: ToastType) {
  if (type === "success") return <CheckCircle2 className="h-4 w-4" />;
  if (type === "error") return <AlertTriangle className="h-4 w-4" />;
  return <Info className="h-4 w-4" />;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: ToastOptions) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      const type = toast.type ?? "info";
      const durationMs = toast.durationMs ?? (type === "error" ? 6000 : 2500);
      setToasts((current) => [
        ...current.slice(-2),
        {
          id,
          title: toast.title,
          description: toast.description,
          type,
          durationMs
        }
      ]);
      window.setTimeout(() => removeToast(id), durationMs);
    },
    [removeToast]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      success: (title, description) => showToast({ title, description, type: "success" }),
      error: (title, description) => showToast({ title, description, type: "error" }),
      info: (title, description) => showToast({ title, description, type: "info" })
    }),
    [showToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-[1000] flex flex-col items-stretch gap-2 md:left-auto md:right-4 md:top-4 md:bottom-auto md:w-96">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              "pointer-events-auto flex items-start gap-3 rounded-lg border bg-card p-3 text-sm shadow-2xl ring-1 ring-black/5 animate-in fade-in slide-in-from-bottom-2 duration-200 md:slide-in-from-top-2",
              toast.type === "success" && "border-emerald-500/60 bg-emerald-950 text-emerald-50 dark:bg-emerald-950",
              toast.type === "error" && "border-destructive/55 bg-destructive text-destructive-foreground",
              toast.type === "info" && "border-border text-foreground"
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                toast.type === "success" && "bg-emerald-500/15 text-emerald-400",
                toast.type === "error" && "bg-destructive/15 text-destructive",
                toast.type === "info" && "bg-muted text-muted-foreground"
              )}
            >
              {toastIcon(toast.type)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{toast.title}</p>
              {toast.description ? (
                <p
                  className={cn(
                    "mt-1 text-xs",
                    toast.type === "success" ? "text-emerald-100/80" : toast.type === "error" ? "text-destructive-foreground/80" : "text-muted-foreground"
                  )}
                >
                  {toast.description}
                </p>
              ) : null}
            </div>
            <button
              className="rounded-md p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
              type="button"
              aria-label="Close"
              onClick={() => removeToast(toast.id)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return value;
}
