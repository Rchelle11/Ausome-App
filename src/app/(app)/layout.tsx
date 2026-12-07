import type { ReactNode } from "react";
import { Suspense } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { PortalShell, type PortalNavItem } from "@/components/shell/PortalShell";
import { getChildren, getSession, signedUrl } from "@/lib/session";
import { isProfessional, isStaff } from "@/lib/roles";
import { ageFromBirthday } from "@/lib/utils";

/** One platform, three portals: the layout follows the account's role (checked again by middleware and RLS). */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { supabase, profile, appUser, user } = await getSession();
  const role = appUser.app_role;
  const fil = profile.language === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const name = profile.display_name || appUser.email;

  const [{ data: unreadMsgs }, { count: unreadNotifs }] = await Promise.all([
    supabase.rpc("my_unread_messages"),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("read_at", null).neq("kind", "message")
      .or(`due_at.is.null,due_at.lte.${new Date().toISOString()}`),
  ]);
  const msgCount = ((unreadMsgs ?? []) as { unread: number }[]).filter((u) => u.unread > 0).length;

  // Professional portal
  if (isProfessional(role)) {
    const { data: sp } = await supabase.from("specialists").select("id,status").eq("user_id", user.id).maybeSingle();
    const { count: pending } = sp
      ? await supabase.from("appointment_bookings").select("id", { count: "exact", head: true }).eq("specialist_id", sp.id).in("status", ["pending", "reschedule_requested"])
      : { count: 0 };
    const nav: PortalNavItem[] = [
      { href: "/professional/dashboard", label: t("Overview", "Buod"), icon: "LayoutDashboard" },
      { href: "/professional/appointments", label: t("Appointments", "Appointments"), short: t("Bookings", "Booking"), icon: "CalendarDays", count: pending ?? 0 },
      { href: "/professional/schedule", label: t("Schedule", "Schedule"), icon: "Clock" },
      { href: "/professional/profile", label: t("Profile", "Profile"), icon: "UserRound", match: ["/pro/register"] },
      { href: "/professional/credentials", label: t("Credentials", "Credentials"), icon: "BadgeCheck" },
      { href: "/professional/practice", label: t("Clinics & services", "Clinic at serbisyo"), icon: "Building2" },
      { href: "/professional/shared", label: t("Shared records", "Shared records"), icon: "FolderOpen", match: ["/pro/shares"] },
      { href: "/messages", label: t("Messages", "Mga mensahe"), short: t("Messages", "Mensahe"), icon: "MessageCircle", count: msgCount },
      { href: "/notifications", label: t("Notifications", "Notipikasyon"), icon: "Bell", count: unreadNotifs ?? 0 },
      { href: "/settings", label: t("Account settings", "Account settings"), icon: "Settings" },
    ];
    const mobile: PortalNavItem[] = [nav[0], nav[1], nav[2], nav[7],
      { ...nav[3], match: ["/pro/register", "/professional/credentials", "/professional/practice", "/professional/shared", "/settings", "/notifications"] }];
    const subtitle = !sp ? t("Registration not finished", "Hindi pa tapos ang registration")
      : sp.status === "verified" ? t("Verified professional", "Beripikadong propesyonal") : t("Verification in progress", "Kasalukuyang vine-verify");
    return (
      <Suspense>
        <PortalShell portal={t("Professional Portal", "Professional Portal")} homeHref="/professional/dashboard" nav={nav} mobileNav={mobile}
          displayName={name} subtitle={subtitle} mascot="elephant">
          {children}
        </PortalShell>
      </Suspense>
    );
  }

  // Admin / reviewer portal
  if (isStaff(role)) {
    // Admins, managers and viewers see every admin tool (viewers read-only); editors see content and community.
    const admin = role === "admin" || role === "manager" || role === "viewer";
    const nav: PortalNavItem[] = [
      { href: "/admin/dashboard", label: "Dashboard", icon: "BarChart3", match: ["/admin?tab=overview"] },
      ...(admin ? [
        { href: "/admin?tab=users", label: "Parents & users", short: "Users", icon: "UserCog" },
        { href: "/admin?tab=specialists", label: "Professionals", short: "Pros", icon: "BadgeCheck" },
        { href: "/admin?tab=billing", label: "Subscriptions", short: "Plans", icon: "Star" },
      ] : []),
      { href: "/admin?tab=community", label: "Community", icon: "Users" },
      ...(admin ? [
        { href: "/admin?tab=messages", label: "Reported messages", icon: "MessageCircle" },
        { href: "/admin?tab=support", label: "Support", icon: "LifeBuoy" },
      ] : []),
      { href: "/admin?tab=content", label: "Content", icon: "BookOpen" },
      ...(admin ? [{ href: "/admin?tab=audit", label: "Audit log", icon: "ClipboardList" }] : []),
    ];
    return (
      <Suspense>
        <PortalShell portal={role === "admin" ? "Admin Portal" : role === "manager" ? "Admin Portal · Manager" : role === "viewer" ? "Admin Portal · View only" : "Editor Portal"} homeHref="/admin/dashboard" nav={nav} mobileNav={nav.slice(0, Math.min(5, nav.length))}
          displayName={name} subtitle={appUser.email} mascot="bear">
          {children}
        </PortalShell>
      </Suspense>
    );
  }

  // Parent portal
  const { children: kids, active } = await getChildren();
  const items = await Promise.all(kids.map(async (c) => ({
    id: c.id, name: c.name, ageLabel: ageFromBirthday(c.birthday).label, photoUrl: await signedUrl(c.photo_path), shared: c.owner_id !== user.id,
  })));
  return (
    <AppShell lang={profile.language} items={items} activeId={active?.id ?? null} isAdmin={false} isPro={false}
      unread={{ messages: msgCount, notifications: unreadNotifs ?? 0 }} displayName={name}>
      {children}
    </AppShell>
  );
}
