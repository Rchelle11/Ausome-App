import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, actions, emoji }: { title: string; subtitle?: string; actions?: ReactNode; emoji?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="h1">{emoji && <span className="mr-2" aria-hidden>{emoji}</span>}{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, tone = "bg-lavender-soft" }: { label: string; value: ReactNode; hint?: string; tone?: string }) {
  return (
    <div className={`rounded-2xl p-4 ${tone}`}>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/**
 * A clickable card that navigates to a module or detail page.
 * The whole card is one link (keyboard-focusable) with a visible arrow.
 */
export function ModuleCard({ href, title, description, icon, tone = "bg-lavender-soft", badge, className }: {
  href: string; title: string; description?: string; icon?: ReactNode; tone?: string; badge?: ReactNode; className?: string;
}) {
  return (
    <Link href={href} className={`card-interactive group flex items-center gap-3 p-4 ${className ?? ""}`}>
      {icon && <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl ${tone}`} aria-hidden>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-semibold">{title}{badge}</span>
        {description && <span className="mt-0.5 block text-sm text-muted">{description}</span>}
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-lavender-dark" />
    </Link>
  );
}
