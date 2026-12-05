"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Loader2, X, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function Spinner({ className }: { className?: string }) {
  return <Loader2 aria-hidden className={cn("h-4 w-4 animate-spin", className)} />;
}

export function Badge({ children, tone = "lavender", className }: { children: ReactNode; tone?: "lavender" | "pink" | "sage" | "sky" | "cream" | "gray" | "red" | "amber"; className?: string }) {
  const tones = {
    lavender: "bg-lavender-soft text-lavender-dark",
    pink: "bg-pink text-[#9a4566]",
    sage: "bg-sage text-[#3f6b4a]",
    sky: "bg-sky text-[#2f5d80]",
    cream: "bg-cream text-ink border border-[#f0e6d8]",
    gray: "bg-gray-100 text-gray-600",
    red: "bg-red-50 text-red-700",
    amber: "bg-amber-50 text-amber-800",
  };
  return <span className={cn("pill", tones[tone], className)}>{children}</span>;
}

export function ProgressBar({ value, max = 100, label, color = "bg-lavender" }: { value: number; max?: number; label?: string; color?: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div>
      {label && <div className="mb-1 flex justify-between text-xs text-muted"><span>{label}</span><span>{pct}%</span></div>}
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-lavender-soft" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-card)] border-2 border-dashed border-[#e8e1f3] bg-white/60 px-6 py-10 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-lavender-soft text-2xl text-lavender">{icon ?? "🌱"}</div>
      <p className="font-semibold">{title}</p>
      {hint && <p className="mt-1 max-w-md text-sm text-muted">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    ref.current?.querySelector<HTMLElement>("input,select,textarea,button")?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={cn("max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6", wide ? "sm:max-w-3xl" : "sm:max-w-xl")}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="h2">{title}</h2>
          <button type="button" onClick={onClose} className="btn-ghost h-10 min-h-0 w-10 px-0" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmButton({ onConfirm, children, message = "Are you sure? This cannot be undone.", className }: { onConfirm: () => Promise<void> | void; children: ReactNode; message?: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className={className ?? "btn-danger"} disabled={busy} onClick={async () => {
      if (!window.confirm(message)) return;
      setBusy(true);
      try { await onConfirm(); } finally { setBusy(false); }
    }}>
      {busy && <Spinner />}{children}
    </button>
  );
}

type Toast = { id: number; message: string; tone: "success" | "error" };
const ToastCtx = createContext<(message: string, tone?: Toast["tone"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((message: string, tone: Toast["tone"] = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={cn("pointer-events-auto flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium shadow-lg", t.tone === "success" ? "bg-ink text-white" : "bg-red-600 text-white")}>
            {t.tone === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}{t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function Alert({ children, tone = "info", title }: { children: ReactNode; tone?: "info" | "warn" | "danger" | "success"; title?: string }) {
  const tones = { info: "bg-sky text-[#2f5d80]", warn: "bg-amber-50 text-amber-900", danger: "bg-red-50 text-red-800", success: "bg-sage text-[#3f6b4a]" };
  return (
    <div className={cn("rounded-2xl px-4 py-3 text-sm", tones[tone])} role={tone === "danger" ? "alert" : undefined}>
      {title && <p className="mb-0.5 font-semibold">{title}</p>}
      {children}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="h2">{children}</h2>
      {action}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="-mx-1 mb-5 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} type="button" onClick={() => onChange(t.value)}
          className={cn("whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition", value === t.value ? "bg-lavender text-white shadow-sm" : "bg-white text-ink hover:bg-lavender-soft")}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
