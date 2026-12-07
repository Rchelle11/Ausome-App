import Link from "next/link";
import { MessageCircle, Search } from "lucide-react";
import { getSession } from "@/lib/session";
import { SAFETY_NOTICE, shortTime } from "@/lib/messages/text";
import { Badge, EmptyState } from "@/components/ui";
import { PageHeader } from "@/components/ui/server";
import { cn } from "@/lib/utils";

export const metadata = { title: "Messages" };

type Part = { conversation_id: string; user_id: string; role: string; display_name: string; archived: boolean; last_read_at: string | null };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ q?: string; view?: string }> }) {
  const { supabase, profile, user } = await getSession();
  const { q: rawQ, view } = await searchParams;
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const q = (rawQ ?? "").trim().slice(0, 100);
  const archivedView = view === "archived";

  const [{ data: convs }, { data: parts }, { data: unread }] = await Promise.all([
    supabase.from("conversations").select("id,last_message_at,last_message_preview,created_at,booking_id").order("last_message_at", { ascending: false, nullsFirst: false }).limit(200),
    supabase.from("conversation_participants").select("conversation_id,user_id,role,display_name,archived,last_read_at").limit(400),
    supabase.rpc("my_unread_messages"),
  ]);
  const ps = (parts ?? []) as Part[];
  const unreadBy = new Map(((unread ?? []) as { conversation_id: string; unread: number }[]).map((u) => [u.conversation_id, u.unread]));

  let matchIds: Set<string> | null = null;
  if (q) {
    const safe = q.replace(/[%_,()\\]/g, " ");
    const { data: hits } = await supabase.from("messages").select("conversation_id").ilike("body", `%${safe}%`).is("deleted_at", null).limit(200);
    matchIds = new Set((hits ?? []).map((h) => h.conversation_id as string));
  }

  const rows = (convs ?? []).map((c) => {
    const me = ps.find((p) => p.conversation_id === c.id && p.user_id === user.id);
    const other = ps.find((p) => p.conversation_id === c.id && p.user_id !== user.id);
    return { ...c, me, other, unread: unreadBy.get(c.id) ?? 0 };
  }).filter((r) => r.me && (archivedView ? r.me.archived : !r.me.archived))
    .filter((r) => !q || matchIds?.has(r.id) || r.other?.display_name.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-5">
      <PageHeader title={t("Messages", "Mga Mensahe")} emoji="💬" subtitle={t("Talk with the professionals you booked or shared records with.", "Makipag-usap sa mga propesyonal na na-book mo o binahagian ng records.")} />
      <p className="rounded-2xl bg-sky/50 p-3 text-sm">{SAFETY_NOTICE[lang]} {t("In an emergency, call 911 or go to the nearest hospital.", "Kung emergency, tumawag sa 911 o pumunta sa pinakamalapit na ospital.")}</p>

      <div className="flex flex-wrap items-center gap-2">
        <form className="relative min-w-0 flex-[1_1_14rem]" role="search">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          {archivedView && <input type="hidden" name="view" value="archived" />}
          <input name="q" defaultValue={q} className="input pl-9" placeholder={t("Search names and messages", "Maghanap ng pangalan at mensahe")} aria-label={t("Search messages", "Maghanap sa mensahe")} />
        </form>
        <div className="flex gap-1 rounded-full bg-white p-1 shadow-[var(--shadow-soft)]">
          <Link href="/messages" className={cn("rounded-full px-3 py-2 text-sm", !archivedView && "bg-lavender-strong text-white")}>{t("Inbox", "Inbox")}</Link>
          <Link href="/messages?view=archived" className={cn("rounded-full px-3 py-2 text-sm", archivedView && "bg-lavender-strong text-white")}>{t("Archived", "Naka-archive")}</Link>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<MessageCircle className="h-6 w-6" />} title={q ? t("No matches", "Walang tugma") : archivedView ? t("No archived conversations", "Walang naka-archive") : t("No conversations yet", "Wala pang usapan")}
          hint={q || archivedView ? undefined : t("You can message a professional after booking a time, sending a request or sharing records. Look for the Message button on your bookings.", "Puwede kang mag-message pagkatapos mag-book, magpadala ng request o magbahagi ng records. Hanapin ang Message button sa booking mo.")}
          action={!q && !archivedView ? <Link href="/specialists" className="btn-primary">{t("Find a specialist", "Maghanap ng espesyalista")}</Link> : undefined} />
      ) : (
        <ul className="card divide-y divide-line p-0">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/messages/${r.id}`} className="flex items-center gap-3 p-4 hover:bg-lavender-soft/50">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lavender-soft font-semibold text-lavender-dark" aria-hidden>{r.other?.display_name?.[0] ?? "?"}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={cn("truncate", r.unread > 0 ? "font-bold" : "font-semibold")}>{r.other?.display_name ?? t("Conversation", "Usapan")}</span>
                    <Badge tone={r.other?.role === "professional" ? "sage" : "pink"}>{r.other?.role === "professional" ? t("Professional", "Propesyonal") : t("Parent", "Magulang")}</Badge>
                  </span>
                  <span className={cn("block truncate text-sm", r.unread > 0 ? "text-ink" : "text-muted")}>{r.last_message_preview ?? t("No messages yet", "Wala pang mensahe")}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {r.last_message_at && <span className="text-xs text-muted">{shortTime(r.last_message_at, lang)}</span>}
                  {r.unread > 0 && <span className="min-w-6 rounded-full bg-lavender-strong px-2 text-center text-xs font-bold text-white" aria-label={t(`${r.unread} unread`, `${r.unread} hindi pa nababasa`)}>{r.unread}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
