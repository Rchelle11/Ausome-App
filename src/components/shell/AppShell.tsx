"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { Briefcase, ChevronDown, LogOut, PanelLeftClose, PanelLeftOpen, Plus, Shield } from "lucide-react";
import { DESKTOP_EXTRA, HELP_NAV, INBOX_NAV, NAV_GROUPS, PRIMARY_NAV, type NavItem } from "./nav";
import { Mascot } from "@/components/mascots/Mascot";
import { Icon } from "./Icon";
import { getDict, type Lang } from "@/lib/i18n";
import { selectChild } from "@/lib/actions/records";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui";

type ChildLite = { id: string; name: string; ageLabel: string; photoUrl: string | null; shared: boolean };

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/parent/dashboard" className={cn("flex items-center gap-2 font-bold text-ink", className)}>
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-lavender-soft to-pink shadow-[var(--shadow-soft)]" aria-hidden><Mascot kind="bear" size={34} still /></span>
      <span className="text-lg font-extrabold tracking-tight">Little<span className="text-lavender-strong">Steps</span></span>
    </Link>
  );
}

function Avatar({ child, size = 36 }: { child: ChildLite | null; size?: number }) {
  if (child?.photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={child.photoUrl} alt="" width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return <span className="flex items-center justify-center rounded-full bg-pink font-semibold text-[#9a4566]" style={{ width: size, height: size }}>{child?.name?.[0] ?? "?"}</span>;
}

function ChildSwitcher({ items, activeId, compact }: { items: ChildLite[]; activeId: string | null; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const active = items.find((c) => c.id === activeId) ?? null;
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="listbox"
        className={cn("flex w-full items-center gap-2 rounded-full bg-white p-2 pr-3 text-left shadow-[var(--shadow-soft)] transition active:scale-[0.98]", compact && "p-1 pr-2")}>
        <Avatar child={active} size={compact ? 30 : 38} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{active?.name ?? "No child selected"}</span>
          {!compact && active && <span className="block text-xs text-muted">{active.ageLabel}</span>}
        </span>
        {pending ? <Spinner /> : <ChevronDown className="h-4 w-4 text-muted" />}
      </button>
      {open && (
        <ul role="listbox" className="ls-pop absolute left-0 right-0 z-40 mt-2 min-w-56 rounded-3xl bg-white p-1.5 shadow-[var(--shadow-lift)]">
          {items.map((c) => (
            <li key={c.id}>
              <button type="button" role="option" aria-selected={c.id === activeId} className={cn("flex w-full items-center gap-2 rounded-xl p-2 text-left text-sm hover:bg-lavender-soft", c.id === activeId && "bg-lavender-soft")}
                onClick={() => { setOpen(false); start(async () => { await selectChild(c.id); router.refresh(); }); }}>
                <Avatar child={c} size={28} />
                <span className="flex-1 truncate">{c.name}</span>
                {c.shared && <span className="text-[10px] text-muted">shared</span>}
              </button>
            </li>
          ))}
          <li><Link href="/children/new" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl p-2 text-sm font-medium text-lavender-dark hover:bg-lavender-soft"><Plus className="h-4 w-4" />Add a child</Link></li>
        </ul>
      )}
    </div>
  );
}

function CountBadge({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return <span className={cn("min-w-5 rounded-full bg-[#c2410c] px-1.5 text-center text-[10px] font-bold leading-5 text-white", className)} aria-hidden>{n > 9 ? "9+" : n}</span>;
}

export function AppShell({ children, lang, items, activeId, isAdmin, isPro = false, unread = { messages: 0, notifications: 0 }, displayName }: {
  children: ReactNode; lang: Lang; items: ChildLite[]; activeId: string | null; isAdmin: boolean; isPro?: boolean;
  unread?: { messages: number; notifications: number }; displayName: string;
}) {
  const countFor = (href: string) => (href === "/messages" ? unread.messages : href === "/notifications" ? unread.notifications : 0);
  const d = getDict(lang);
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => { setCollapsed(localStorage.getItem("ls_sidebar") === "collapsed"); }, []);
  const toggleSidebar = () => setCollapsed((c) => { localStorage.setItem("ls_sidebar", c ? "open" : "collapsed"); return !c; });
  const [moreOpen, setMoreOpen] = useState(true);
  useEffect(() => { setMoreOpen(localStorage.getItem("ls_more") !== "closed"); }, []);
  const toggleMore = () => setMoreOpen((o) => { localStorage.setItem("ls_more", o ? "closed" : "open"); return !o; });
  const isActive = (href: string) => path === href || path.startsWith(href + "/");
  const isHubActive = (n: NavItem) => isActive(n.href) || (n.match ?? []).some(isActive);

  const sideLink = (n: NavItem, active: boolean) => (
    <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} title={collapsed ? d[n.key] : undefined}
      className={cn("flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-sm font-semibold transition-[background-color,color,transform] duration-200 active:scale-[0.98]",
        collapsed && "justify-center px-0",
        active ? "bg-gradient-to-r from-[#7a66cf] to-[#6553be] text-white shadow-[0_8px_18px_-8px_rgb(94_75_181/0.6)]"
          : n.highlight ? "bg-pink font-bold text-[#8a3d63] hover:bg-[#f5d8e8]"
          : "text-ink hover:bg-lavender-soft")}>
      <span className="relative shrink-0"><Icon name={n.icon} className="h-[18px] w-[18px]" />{collapsed && <CountBadge n={countFor(n.href)} className="absolute -right-2.5 -top-2" />}</span>
      <span className={cn("flex-1", collapsed && "sr-only")}>{d[n.key]}{countFor(n.href) > 0 && <span className="sr-only"> ({countFor(n.href)})</span>}</span>
      {!collapsed && <CountBadge n={countFor(n.href)} />}
    </Link>
  );

  const signOut = async () => {
    await createClient().auth.signOut();
    window.location.assign("/login");
  };

  const groupTitle = (g: (typeof NAV_GROUPS)[number]) => (g.key ? d[g.key] : null);

  return (
    <div className={cn("app-glow min-h-dvh transition-[padding] duration-200", collapsed ? "lg:pl-24" : "lg:pl-[19rem]")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
      {/* Desktop sidebar (collapsible) */}
      <aside className={cn("fixed inset-y-3 left-3 z-30 hidden flex-col rounded-[2rem] border border-white bg-white/80 py-5 shadow-[var(--shadow-soft)] backdrop-blur-xl transition-[width] duration-200 lg:flex", collapsed ? "w-[4.5rem] px-2.5" : "w-72 px-4")}>
        <div className={cn("flex items-center", collapsed ? "flex-col gap-3" : "justify-between")}>
          <Logo className={cn("px-2", collapsed && "px-0 [&>span:last-child]:hidden")} />
          <button type="button" onClick={toggleSidebar} className="icon-btn h-9 w-9 text-muted" aria-label={collapsed ? d.expand : d.collapse} title={collapsed ? d.expand : d.collapse} aria-expanded={!collapsed}>
            {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
          </button>
        </div>
        {!collapsed && <div className="mt-5"><ChildSwitcher items={items} activeId={activeId} /></div>}
        <nav className="mt-4 flex-1 space-y-4 overflow-y-auto overflow-x-hidden pr-1" aria-label="Main">
          <div className="space-y-0.5">
            {PRIMARY_NAV.map((n) => sideLink(n, isHubActive(n)))}
            {DESKTOP_EXTRA.map((n) => sideLink(n, isActive(n.href)))}
          </div>
          <div className="space-y-0.5">
            {sideLink(HELP_NAV, isActive(HELP_NAV.href))}
            {INBOX_NAV.map((n) => sideLink(n, isActive(n.href)))}
          </div>
          <div>
            {collapsed ? <hr className="mx-2 mb-2 border-line" /> : (
              <button type="button" onClick={toggleMore} aria-expanded={moreOpen}
                className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted hover:bg-lavender-soft">
                {d.groupMore}<ChevronDown className={cn("h-4 w-4 transition-transform", moreOpen && "rotate-180")} />
              </button>
            )}
            {(moreOpen || collapsed) && (
              <div className="mt-1 space-y-3">
                {NAV_GROUPS.map((g, gi) => {
                  const items = g.items.filter((n) => n.href !== HELP_NAV.href && ![...INBOX_NAV, ...DESKTOP_EXTRA].some((x) => x.href === n.href));
                  return (
                    <div key={gi}>
                      {groupTitle(g) && !collapsed && <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wide text-muted/80">{groupTitle(g)}</p>}
                      <div className="space-y-0.5">{items.map((n) => sideLink(n, isActive(n.href)))}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {(isPro || isAdmin) && <hr className="mx-2 border-line" />}
          {isPro && (
            <Link href="/pro" aria-current={isActive("/pro") ? "page" : undefined} title={collapsed ? d.proPortal : undefined} className={cn("flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors", collapsed && "justify-center px-0", isActive("/pro") ? "bg-lavender-strong text-white" : "text-ink hover:bg-lavender-soft")}><Briefcase className="h-[18px] w-[18px] shrink-0" /><span className={cn(collapsed && "sr-only")}>{d.proPortal}</span></Link>
          )}
          {isAdmin && (
            <Link href="/admin" aria-current={isActive("/admin") ? "page" : undefined} title={collapsed ? d.admin : undefined} className={cn("flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors", collapsed && "justify-center px-0", isActive("/admin") ? "bg-lavender-strong text-white" : "text-ink hover:bg-lavender-soft")}><Shield className="h-[18px] w-[18px] shrink-0" /><span className={cn(collapsed && "sr-only")}>{d.admin}</span></Link>
          )}
        </nav>
        <div className={cn("mt-3 flex items-center border-t border-line pt-3 text-sm", collapsed ? "justify-center" : "justify-between")}>
          {!collapsed && <span className="truncate text-muted">{displayName}</span>}
          <button onClick={signOut} className={cn("btn-ghost min-h-10 px-3", collapsed && "w-11 px-0")} title={d.signOut} aria-label={collapsed ? d.signOut : undefined}><LogOut className="h-4 w-4" />{!collapsed && d.signOut}</button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center gap-2 bg-[#faf8ff]/75 px-3 py-2 backdrop-blur-xl lg:hidden">
        <Logo className="shrink-0 [&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
        <div className="min-w-0 flex-1"><ChildSwitcher items={items} activeId={activeId} compact /></div>
        {INBOX_NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined} aria-label={`${d[n.key]}${countFor(n.href) ? ` (${countFor(n.href)})` : ""}`}
            className={cn("relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-[var(--shadow-soft)] transition active:scale-95", isActive(n.href) ? "bg-lavender-soft text-lavender-dark" : "bg-white text-ink")}>
            <Icon name={n.icon} className="h-5 w-5" /><CountBadge n={countFor(n.href)} className="absolute right-0 top-1" />
          </Link>
        ))}
        <Link href={HELP_NAV.href} aria-current={isActive(HELP_NAV.href) ? "page" : undefined}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-pink px-3 text-sm font-bold text-[#8a3d63] shadow-[var(--shadow-soft)] active:scale-95">
          <Icon name={HELP_NAV.icon} className="h-4 w-4" />{d.helpShort}
        </Link>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 pb-36 pt-3 sm:px-6 lg:px-8 lg:pb-16 lg:pt-8">{children}</main>

      {/* AI companion: one tap from every screen */}
      {!isActive("/assistant") && (
        <Link href="/assistant" aria-label={d.assistant}
          className="group fixed bottom-[6.5rem] right-4 z-30 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#a99aef] to-[#6e5ac4] shadow-[0_14px_30px_-10px_rgb(94_75_181/0.7)] ring-4 ring-white transition hover:-translate-y-0.5 active:scale-95 lg:bottom-8 lg:right-8">
          <Mascot kind="cloud" size={52} still className="transition-transform duration-300 group-hover:scale-110" />
          <span className="pointer-events-none absolute -top-1 right-0 rounded-full bg-white px-1.5 text-[10px] font-extrabold text-lavender-dark shadow">AI</span>
        </Link>
      )}

      {/* Mobile bottom nav: the five main places */}
      <nav className="fixed inset-x-2 bottom-3 z-30 grid grid-cols-5 gap-0 min-[360px]:inset-x-3 min-[360px]:gap-1 rounded-[1.75rem] border border-white bg-white/90 p-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] shadow-[0_12px_32px_-12px_rgb(94_75_181/0.4)] backdrop-blur-xl lg:hidden" aria-label="Primary">
        {PRIMARY_NAV.map((n) => {
          const on = isHubActive(n);
          return (
            <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
              className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[1.25rem] px-0 text-center text-[10px] font-bold leading-tight tracking-tight min-[360px]:text-[11px] min-[360px]:tracking-normal transition-[background-color,color,transform] duration-200 active:scale-95",
                on ? "bg-lavender-soft text-lavender-dark" : "text-muted")}>
              <Icon name={n.icon} className={cn("h-[22px] w-[22px] transition-transform duration-200", on && "-translate-y-px scale-110")} />
              <span className="block w-full truncate">{d[n.key]}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
