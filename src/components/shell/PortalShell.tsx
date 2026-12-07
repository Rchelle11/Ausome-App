"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { LogOut } from "lucide-react";
import { Mascot, type MascotKind } from "@/components/mascots/Mascot";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";

export type PortalNavItem = { href: string; label: string; icon: string; count?: number; match?: string[]; /** Shorter label for the phone bottom bar. */ short?: string };

/**
 * The professional and admin portals: a calmer, organised layout with the same LittleSteps look.
 * Parents use AppShell instead.
 */
export function PortalShell({ children, portal, homeHref, nav, mobileNav, displayName, subtitle, mascot = "elephant" }: {
  children: ReactNode; portal: string; homeHref: string; nav: PortalNavItem[]; mobileNav: PortalNavItem[];
  displayName: string; subtitle?: string; mascot?: MascotKind;
}) {
  const path = usePathname();
  const search = useSearchParams();
  const here = `${path}${search.toString() ? `?${search.toString()}` : ""}`;
  const isOn = (n: PortalNavItem) => {
    if (n.href.includes("?")) return here === n.href;
    return path === n.href || path.startsWith(n.href + "/") || (n.match ?? []).some((m) => (m.includes("?") ? here === m : path === m || path.startsWith(m + "/")));
  };
  const signOut = async () => { await createClient().auth.signOut(); window.location.assign("/login"); };

  const Badge = ({ n }: { n?: number }) => (n ? <span className="min-w-5 rounded-full bg-[#c2410c] px-1.5 text-center text-[10px] font-bold leading-5 text-white" aria-hidden>{n > 9 ? "9+" : n}</span> : null);

  return (
    <div className="app-glow min-h-dvh lg:pl-[18.5rem]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
      <aside className="fixed inset-y-3 left-3 z-30 hidden w-[17.5rem] flex-col rounded-[2rem] border border-white bg-white/85 px-4 py-5 shadow-[var(--shadow-soft)] backdrop-blur-xl lg:flex">
        <Link href={homeHref} className="flex items-center gap-2 px-2 font-bold text-ink">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-sky to-lavender-soft shadow-[var(--shadow-soft)]" aria-hidden><Mascot kind={mascot} size={34} still /></span>
          <span className="leading-tight"><span className="block text-lg font-extrabold tracking-tight">Little<span className="text-lavender-strong">Steps</span></span>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">{portal}</span></span>
        </Link>
        <nav className="mt-6 flex-1 space-y-0.5 overflow-y-auto" aria-label={portal}>
          {nav.map((n) => {
            const on = isOn(n);
            return (
              <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                className={cn("flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-sm font-semibold transition active:scale-[0.98]",
                  on ? "bg-gradient-to-r from-[#7a66cf] to-[#6553be] text-white shadow-[0_8px_18px_-8px_rgb(94_75_181/0.6)]" : "text-ink hover:bg-lavender-soft")}>
                <Icon name={n.icon} className="h-[18px] w-[18px] shrink-0" />
                <span className="flex-1">{n.label}</span>
                <Badge n={n.count} />
              </Link>
            );
          })}
        </nav>
        <div className="mt-3 border-t border-line pt-3 text-sm">
          <p className="truncate px-1 font-semibold">{displayName}</p>
          {subtitle && <p className="truncate px-1 text-xs text-muted">{subtitle}</p>}
          <button onClick={signOut} className="btn-ghost mt-2 min-h-10 w-full justify-start px-3"><LogOut className="h-4 w-4" />Sign out</button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center gap-2 bg-[#faf8ff]/80 px-3 py-2 backdrop-blur-xl lg:hidden">
        <Link href={homeHref} className="flex min-w-0 flex-1 items-center gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky to-lavender-soft" aria-hidden><Mascot kind={mascot} size={32} still /></span>
          <span className="min-w-0 leading-tight"><span className="block truncate font-extrabold">Little<span className="text-lavender-strong">Steps</span></span>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">{portal}</span></span>
        </Link>
        <button onClick={signOut} className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-[var(--shadow-soft)]" aria-label="Sign out"><LogOut className="h-5 w-5" /></button>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 pb-36 pt-3 sm:px-6 lg:px-8 lg:pb-16 lg:pt-8">{children}</main>

      <nav className="fixed inset-x-2 bottom-3 z-30 grid gap-0 min-[360px]:inset-x-3 min-[360px]:gap-1 rounded-[1.75rem] border border-white bg-white/90 p-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] shadow-[0_12px_32px_-12px_rgb(94_75_181/0.4)] backdrop-blur-xl lg:hidden"
        style={{ gridTemplateColumns: `repeat(${mobileNav.length}, minmax(0, 1fr))` }} aria-label="Primary">
        {mobileNav.map((n) => {
          const on = isOn(n);
          return (
            <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
              className={cn("relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[1.25rem] px-0 text-center text-[10px] font-bold leading-tight tracking-tight min-[360px]:text-[11px] min-[360px]:tracking-normal transition active:scale-95",
                on ? "bg-lavender-soft text-lavender-dark" : "text-muted")}>
              <Icon name={n.icon} className={cn("h-[22px] w-[22px] transition-transform", on && "scale-110")} />
              <span className="block w-full truncate">{n.short ?? n.label}</span>
              {n.count ? <span className="absolute right-2 top-1"><Badge n={n.count} /></span> : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
