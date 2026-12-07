"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Loader2, X, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Mascot, type MascotKind } from "@/components/mascots/Mascot";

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
      <div className="h-3 w-full overflow-hidden rounded-full bg-lavender-soft" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={cn("ls-grow h-full rounded-full transition-all duration-700", color)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, hint, action, mascot = "bunny" }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode; mascot?: MascotKind | false }) {
  return (
    <div className="ls-rise flex flex-col items-center rounded-[var(--radius-card)] border-2 border-dashed border-[#e2dbfb] bg-white/70 px-6 py-10 text-center">
      {mascot ? (
        <div className="relative mb-2">
          <Mascot kind={mascot} mood="wave" size={104} />
          {icon && <span className="absolute -right-2 top-1 flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg text-lavender shadow-[var(--shadow-soft)] [&>svg]:h-5 [&>svg]:w-5" aria-hidden>{icon}</span>}
        </div>
      ) : <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-lavender-soft text-2xl text-lavender">{icon ?? "🌱"}</div>}
      <p className="font-semibold">{title}</p>
      {hint && <p className="mt-1 max-w-md text-sm text-muted">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // Keep the latest onClose without re-running the effect: callers pass a new function on
  // every render, and re-running would move focus away from the field being typed in
  // (on phones that closes the keyboard after every letter).
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    // Focus the dialog once when it opens. On touch screens we don't open the keyboard
    // until the person taps a field.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const first = ref.current?.querySelector<HTMLElement>("[data-autofocus],input:not([type=hidden]):not([type=checkbox]),select,textarea");
    if (first && !touch) first.focus(); else ref.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={cn("max-h-[92dvh] w-full max-w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl outline-none sm:rounded-3xl sm:p-6", wide ? "sm:max-w-3xl" : "sm:max-w-xl")}>
        <div className="mx-auto -mt-2 mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" aria-hidden />
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="h2 min-w-0">{title}</h2>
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
          className={cn("whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition", value === t.value ? "bg-lavender-strong text-white shadow-sm" : "bg-white text-ink hover:bg-lavender-soft")}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared interaction components (design system)
// ---------------------------------------------------------------------------
type ButtonVariant = "primary" | "secondary" | "tertiary" | "ghost" | "danger";
const VARIANT: Record<ButtonVariant, string> = { primary: "btn-primary", secondary: "btn-secondary", tertiary: "btn-soft", ghost: "btn-ghost", danger: "btn-danger" };

/** Button with variants and a loading state. Use for actions; use Link (with ButtonLink classes) for navigation. */
export function Button({ variant = "primary", loading, className, children, disabled, type = "button", ...rest }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; loading?: boolean }) {
  return (
    <button type={type} {...rest} disabled={disabled || loading} aria-busy={loading || undefined} className={cn(VARIANT[variant], className)}>
      {loading && <Spinner />}{children}
    </button>
  );
}
export const buttonClass = (variant: ButtonVariant = "primary", className?: string) => cn(VARIANT[variant], className);

/** Square icon-only button with an accessible label (and matching tooltip). */
export function IconButton({ label, children, className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} {...rest} className={cn("icon-btn", className)}>{children}</button>;
}

/** Small "?" that shows a short explanation on hover, focus or tap. */
export function Tooltip({ text, label = "More info", children }: { text: string; label?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useRef(`tt-${Math.random().toString(36).slice(2, 8)}`).current;
  return (
    <span className="relative inline-flex align-middle" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-label={label} aria-describedby={open ? id : undefined} aria-expanded={open}
        onClick={() => setOpen((o) => !o)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        className="inline-flex h-6 min-w-6 items-center justify-center rounded-full text-muted transition-colors hover:bg-lavender-soft hover:text-lavender-dark">
        {children ?? <span aria-hidden className="flex h-4 w-4 items-center justify-center rounded-full border border-current text-[10px] font-bold">?</span>}
      </button>
      {open && (
        <span role="tooltip" id={id} className="absolute bottom-full left-1/2 z-50 mb-2 w-60 -translate-x-1/2 rounded-xl bg-ink px-3 py-2 text-xs font-normal leading-snug text-white shadow-lg">
          {text}
        </span>
      )}
    </span>
  );
}

/** Progressive disclosure: a short label that expands to more detail. */
export function Help({ title, children, defaultOpen, className }: { title: string; children: ReactNode; defaultOpen?: boolean; className?: string }) {
  return (
    <details open={defaultOpen} className={cn("group rounded-2xl border border-line bg-white/70 [&_summary::-webkit-details-marker]:hidden", className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-lavender-soft/60">
        <span className="flex items-center gap-2">{title}</span>
        <span aria-hidden className="text-muted transition-transform duration-200 group-open:rotate-180">▾</span>
      </summary>
      <div className="px-4 pb-4 pt-1 text-sm leading-relaxed text-ink/90">{children}</div>
    </details>
  );
}

/** Step/percentage progress for lessons and questionnaires. */
export function ProgressIndicator({ value, total, label }: { value: number; total: number; label?: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted"><span>{label}</span><span>{value}/{total}</span></div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-lavender-soft" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={total} aria-label={label ?? "Progress"}>
        <div className="h-full rounded-full bg-lavender transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function LoadingState({ label = "Loading…", rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-[var(--radius-card)] bg-white/80" />)}
    </div>
  );
}

/** Menu button with keyboard and outside-click handling. */
export function Dropdown({ label, icon, items, align = "right", buttonClassName }: {
  label: string; icon?: ReactNode; align?: "left" | "right"; buttonClassName?: string;
  items: { label: string; onSelect: () => void; danger?: boolean }[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    ref.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={icon ? label : undefined} title={icon ? label : undefined}
        onClick={() => setOpen(!open)} className={buttonClassName ?? (icon ? "icon-btn" : "btn-ghost")}>
        {icon ?? label}
      </button>
      {open && (
        <div role="menu" className={cn("absolute z-40 mt-1 min-w-44 rounded-2xl border border-line bg-white p-1.5 text-sm shadow-[var(--shadow-lift)]", align === "right" ? "right-0" : "left-0")}
          onKeyDown={(e) => {
            const els = Array.from(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
            const i = els.indexOf(document.activeElement as HTMLElement);
            if (e.key === "ArrowDown") { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
            if (e.key === "ArrowUp") { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
          }}>
          {items.map((it) => (
            <button key={it.label} type="button" role="menuitem" onClick={() => { setOpen(false); it.onSelect(); }}
              className={cn("flex min-h-10 w-full items-center rounded-xl px-3 text-left transition-colors", it.danger ? "text-red-700 hover:bg-red-50" : "hover:bg-lavender-soft")}>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
