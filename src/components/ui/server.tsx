import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Mascot, type MascotKind, type MascotMood } from "@/components/mascots/Mascot";

const KINDS: MascotKind[] = ["bear", "bunny", "frog", "elephant", "cloud"];
/** Same page, same friend: the character is picked from the title so it never jumps around. */
const kindFor = (title: string) => KINDS[[...title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % KINDS.length];

export function PageHeader({ title, subtitle, actions, emoji, mascot, mood = "happy" }: {
  title: string; subtitle?: string; actions?: ReactNode; emoji?: string; mascot?: MascotKind | false; mood?: MascotMood;
}) {
  const kind = mascot === false ? null : mascot ?? kindFor(title);
  return (
    <div className="ls-rise relative mb-6 overflow-hidden rounded-[2rem] bg-gradient-to-br from-lavender-soft via-white to-pink px-5 py-5 shadow-[var(--shadow-soft)] sm:px-7 sm:py-6">
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-lavender-light/25 blur-2xl" />
      <span aria-hidden className="pointer-events-none absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-sky blur-2xl" />
      <div className="relative flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="h1 flex items-center gap-2.5">
            {emoji && <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-xl shadow-[var(--shadow-soft)]" aria-hidden>{emoji}</span>}
            <span className="min-w-0">{title}</span>
          </h1>
          {subtitle && <p className="mt-2 max-w-2xl text-sm text-muted">{subtitle}</p>}
          {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
        </div>
        {kind && <Mascot kind={kind} mood={mood} size={96} className="hidden shrink-0 self-end sm:block" />}
      </div>
    </div>
  );
}

export function StatCard({ label, value, hint, tone = "bg-lavender-soft" }: { label: string; value: ReactNode; hint?: string; tone?: string }) {
  return (
    <div className={`rounded-3xl p-4 ${tone}`}>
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
      {icon && <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl shadow-[inset_0_-3px_0_rgb(0_0_0/0.04)] ${tone}`} aria-hidden>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-semibold">{title}{badge}</span>
        {description && <span className="mt-0.5 block text-sm text-muted">{description}</span>}
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-lavender-dark" />
    </Link>
  );
}
