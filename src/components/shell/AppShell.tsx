"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { Briefcase, ChevronDown, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Plus, Shield, X } from "lucide-react";
import { HELP_NAV, INBOX_NAV, NAV_GROUPS, PRIMARY_NAV, type NavItem } from "./nav";
import { Icon } from "./Icon";
import { getDict, type Lang } from "@/lib/i18n";
import { selectChild } from "@/lib/actions/records";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui";

type ChildLite = { id: string; name: string; ageLabel: string; photoUrl: string | null; shared: boolean };

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/dashboard" className={cn("flex items-center gap-2 font-bold text-ink", className)}>
      <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-lavender text-lg text-white" aria-hidden>👣</span>
      <span className="text-lg tracking-tight">Little<span className="text-lavender">Steps</span></span>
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
        className={cn("flex w-full items-center gap-2 rounded-2xl bg-white p-2 text-left shadow-[var(--shadow-soft)]", compact && "p-1.5 pr-2")}>
        <Avatar child={active} size={compact ? 30 : 38} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{active?.name ?? "No child selected"}</span>
          {!compact && active && <span className="block text-xs text-muted">{active.ageLabel}</span>}
        </span>
        {pending ? <Spinner /> : <ChevronDown className="h-4 w-4 text-muted" />}
      </button>
      {open && (
        <ul role="listbox" className="absolute left-0 right-0 z-40 mt-2 min-w-56 rounded-2xl bg-white p-1.5 shadow-xl">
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
  const [more, setMore] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => { setCollapsed(localStorage.getItem("ls_sidebar") === "collapsed"); }, []);
  const toggleSidebar = () => setCollapsed((c) => { localStorage.setItem("ls_sidebar", c ? "open" : "collapsed"); return !c; });
  useEffect(() => { setMore(false); }, [path]);
  const [moreOpen, setMoreOpen] = useState(true);
  useEffect(() => { setMoreOpen(localStorage.getItem("ls_more") !== "closed"); }, []);
  const toggleMore = () => setMoreOpen((o) => { localStorage.setItem("ls_more", o ? "closed" : "open"); return !o; });
  const isActive = (href: string) => path === href || path.startsWith(href + "/");
  const isHubActive = (n: NavItem) => isActive(n.href) || (n.match ?? []).some(isActive);

  const sideLink = (n: NavItem, active: boolean) => (
    <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} title={collapsed ? d[n.key] : undefined}
      className={cn("flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors duration-200",
        collapsed && "justify-center px-0",
        active ? "bg-lavender text-white shadow-sm"
          : n.highlight ? "bg-lavender-soft font-semibold text-lavender-dark hover:bg-[#e5dcf3]"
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
    <div className={cn("min-h-dvh transition-[padding] duration-200", collapsed ? "lg:pl-20" : "lg:pl-72")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
      {/* Desktop sidebar (collapsible) */}
      <aside className={cn("fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-white/85 py-5 backdrop-blur transition-[width] duration-200 lg:flex", collapsed ? "w-20 px-3" : "w-72 px-4")}>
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
                  const items = g.items.filter((n) => n.href !== HELP_NAV.href && !INBOX_NAV.some((x) => x.href === n.href));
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
            <Link href="/pro" aria-current={isActive("/pro") ? "page" : undefined} title={collapsed ? d.proPortal : undefined} className={cn("flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors", collapsed && "justify-center px-0", isActive("/pro") ? "bg-lavender text-white" : "text-ink hover:bg-lavender-soft")}><Briefcase className="h-[18px] w-[18px] shrink-0" /><span className={cn(collapsed && "sr-only")}>{d.proPortal}</span></Link>
          )}
          {isAdmin && (
            <Link href="/admin" aria-current={isActive("/admin") ? "page" : undefined} title={collapsed ? d.admin : undefined} className={cn("flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors", collapsed && "justify-center px-0", isActive("/admin") ? "bg-lavender text-white" : "text-ink hover:bg-lavender-soft")}><Shield className="h-[18px] w-[18px] shrink-0" /><span className={cn(collapsed && "sr-only")}>{d.admin}</span></Link>
          )}
        </nav>
        <div className={cn("mt-3 flex items-center border-t border-line pt-3 text-sm", collapsed ? "justify-center" : "justify-between")}>
          {!collapsed && <span className="truncate text-muted">{displayName}</span>}
          <button onClick={signOut} className={cn("btn-ghost min-h-10 px-3", collapsed && "w-11 px-0")} title={d.signOut} aria-label={collapsed ? d.signOut : undefined}><LogOut className="h-4 w-4" />{!collapsed && d.signOut}</button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-cream/90 px-3 py-2 backdrop-blur lg:hidden">
        <Logo className="shrink-0 [&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
        <div className="min-w-0 flex-1"><ChildSwitcher items={items} activeId={activeId} compact /></div>
        {INBOX_NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined} aria-label={`${d[n.key]}${countFor(n.href) ? ` (${countFor(n.href)})` : ""}`}
            className={cn("relative flex h-11 w-10 shrink-0 items-center justify-center rounded-full", isActive(n.href) ? "bg-lavender-soft text-lavender-dark" : "text-ink")}>
            <Icon name={n.icon} className="h-5 w-5" /><CountBadge n={countFor(n.href)} className="absolute right-0 top-1" />
          </Link>
        ))}
        <Link href={HELP_NAV.href} aria-current={isActive(HELP_NAV.href) ? "page" : undefined}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-lavender-strong px-3 text-sm font-bold text-white shadow-sm active:scale-95">
          <Icon name={HELP_NAV.icon} className="h-4 w-4" />{d.helpShort}
        </Link>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 pb-32 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">{children}</main>

      {/* Mobile bottom nav: the five main places, then More */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Primary">
        {PRIMARY_NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={isHubActive(n) ? "page" : undefined}
            className={cn("flex min-h-16 flex-col items-center justify-center gap-1 px-0.5 text-center text-[10.5px] font-medium leading-tight transition-transform active:scale-95", isHubActive(n) ? "text-lavender-dark" : "text-muted")}>
            <span className={cn("flex h-8 w-11 items-center justify-center rounded-full", isHubActive(n) && "bg-lavender-soft")}><Icon name={n.icon} className="h-5 w-5" /></span>
            {d[n.key]}
          </Link>
        ))}
        <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog"
          className={cn("flex min-h-16 flex-col items-center justify-center gap-1 text-[10.5px] font-medium", more ? "text-lavender-dark" : "text-muted")}>
          <span className="flex h-8 w-11 items-center justify-center rounded-full"><Menu className="h-5 w-5" /></span>
          {d.more}
        </button>
      </nav>

      {/* Full menu (mobile), grouped by what the parent needs */}
      {more && (
        <div className="fixed inset-0 z-50 bg-ink/40 lg:hidden" onClick={() => setMore(false)}>
          <div className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-3xl bg-white p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={d.more}>
            <div className="mb-3 flex items-center justify-between"><p className="h2">{d.more}</p><button className="btn-ghost h-10 w-10 px-0" onClick={() => setMore(false)} aria-label="Close"><X className="h-5 w-5" /></button></div>
            <div className="space-y-5">
              {NAV_GROUPS.filter((g) => g.key).map((g, gi) => (
                <section key={gi}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{groupTitle(g)}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {g.items.map((n) => (
                      <Link key={n.href} href={n.href} onClick={() => setMore(false)}
                        className={cn("flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl p-3 text-center text-xs font-medium transition-transform active:scale-[0.97]",
                          isActive(n.href) ? "bg-lavender text-white" : n.highlight ? "bg-lavender-soft font-bold text-lavender-dark ring-2 ring-lavender" : "bg-lavender-soft/60")}>
                        <Icon name={n.icon} className="h-5 w-5" />{d[n.key]}
                      </Link>
                    ))}
                    {g.key === "groupAccount" && isPro && <Link href="/pro" onClick={() => setMore(false)} className="flex flex-col items-center gap-1.5 rounded-2xl bg-lavender-soft/60 p-3 text-xs font-medium active:scale-[0.98]"><Briefcase className="h-5 w-5" />{d.proPortal}</Link>}
                    {g.key === "groupAccount" && isAdmin && <Link href="/admin" onClick={() => setMore(false)} className="flex flex-col items-center gap-1.5 rounded-2xl bg-lavender-soft/60 p-3 text-xs font-medium active:scale-[0.98]"><Shield className="h-5 w-5" />{d.admin}</Link>}
                  </div>
                </section>
              ))}
            </div>
            <button onClick={signOut} className="btn-soft mt-5 w-full"><LogOut className="h-4 w-4" />{d.signOut}</button>
          </div>
        </div>
      )}
    </div>
  );
}
