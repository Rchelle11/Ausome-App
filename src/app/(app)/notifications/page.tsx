import Link from "next/link";
import { Bell } from "lucide-react";
import { getSession } from "@/lib/session";
import { NOTIF_KINDS } from "@/lib/messages/text";
import { EmptyState } from "@/components/ui";
import { PageHeader } from "@/components/ui/server";
import { cn } from "@/lib/utils";
import { MarkAllRead, NotificationRow } from "./NotificationsClient";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { supabase, profile, user } = await getSession();
  const { kind } = await searchParams;
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const filter = kind && NOTIF_KINDS[kind] ? kind : null;

  let q = supabase.from("notifications").select("id,kind,title,body,link,due_at,read_at,created_at").eq("user_id", user.id)
    .or(`due_at.is.null,due_at.lte.${new Date().toISOString()}`).order("created_at", { ascending: false }).limit(100);
  if (filter) q = q.eq("kind", filter);
  const { data } = await q;
  const rows = data ?? [];
  const unread = rows.filter((r) => !r.read_at).length;
  const kinds = ["message", "appointment", "community", "subscription", "verification", "reminder", "system"];

  return (
    <div className="space-y-5">
      <PageHeader title={t("Notifications", "Mga Abiso")} emoji="🔔" subtitle={t("Updates about messages, appointments, Parent Circle and your account.", "Mga update tungkol sa mensahe, appointment, Parent Circle at account mo.")}
        actions={<div className="flex gap-2">{unread > 0 && <MarkAllRead lang={lang} />}<Link href="/settings#notifications" className="btn-ghost">{t("Settings", "Settings")}</Link></div>} />
      <nav className="flex gap-1.5 overflow-x-auto pb-1" aria-label={t("Filter", "Salain")}>
        <Link href="/notifications" className={cn("shrink-0 rounded-full px-3 py-2 text-sm", !filter ? "bg-lavender-strong text-white" : "bg-white shadow-[var(--shadow-soft)]")}>{t("All", "Lahat")}</Link>
        {kinds.map((k) => (
          <Link key={k} href={`/notifications?kind=${k}`} className={cn("shrink-0 rounded-full px-3 py-2 text-sm", filter === k ? "bg-lavender-strong text-white" : "bg-white shadow-[var(--shadow-soft)]")}>
            {NOTIF_KINDS[k].emoji} {NOTIF_KINDS[k][lang]}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState icon={<Bell className="h-6 w-6" />} title={t("You're all caught up", "Wala kang bagong abiso")} hint={t("New updates will appear here.", "Lalabas dito ang mga bagong update.")} />
      ) : (
        <ul className="card divide-y divide-line p-0">
          {rows.map((n) => <NotificationRow key={n.id} lang={lang} n={n} />)}
        </ul>
      )}
    </div>
  );
}
