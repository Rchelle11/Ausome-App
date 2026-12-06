import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getPlan, getSession } from "@/lib/session";
import { BOOKING_STATUS, phTime } from "@/lib/specialists/text";
import { Badge } from "@/components/ui";
import { ThreadClient, type Msg } from "./ThreadClient";

export const metadata = { title: "Conversation" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, profile, user } = await getSession();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);

  const { data: conv } = await supabase.from("conversations").select("id,parent_id,specialist_id,booking_id").eq("id", id).maybeSingle();
  if (!conv) notFound();

  const [{ data: parts }, { data: msgs }, { data: atts }, { data: blocks }, { data: bookings }] = await Promise.all([
    supabase.from("conversation_participants").select("user_id,role,display_name,last_read_at,archived").eq("conversation_id", id),
    supabase.from("messages").select("id,sender_id,body,created_at,deleted_at,booking_id").eq("conversation_id", id).order("created_at", { ascending: false }).limit(200),
    supabase.from("message_attachments").select("id,message_id,storage_path,file_name,mime_type").eq("conversation_id", id),
    supabase.from("message_blocks").select("blocked_id"),
    supabase.from("appointment_bookings").select("id,starts_at,status,mode").eq("parent_id", conv.parent_id).eq("specialist_id", conv.specialist_id).order("starts_at", { ascending: false }).limit(10),
  ]);
  const me = (parts ?? []).find((p) => p.user_id === user.id);
  const other = (parts ?? []).find((p) => p.user_id !== user.id);
  if (!me) notFound();

  const messages: Msg[] = (msgs ?? []).reverse().map((m) => ({
    ...m, attachments: (atts ?? []).filter((a) => a.message_id === m.id).map((a) => ({ id: a.id, path: a.storage_path, name: a.file_name, mime: a.mime_type })),
  }));
  const iBlocked = !!other && (blocks ?? []).some((b) => b.blocked_id === other.user_id);
  // Professionals are never charged; parents need Plus to send (the database enforces this too).
  const canSend = me.role === "professional" || (await getPlan()).plus;
  const linked = (bookings ?? []).find((b) => b.id === conv.booking_id) ?? (bookings ?? [])[0];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3">
      <div className="flex items-center gap-3">
        <Link href="/messages" className="icon-btn h-11 w-11" aria-label={t("Back to messages", "Bumalik sa mensahe")}><ArrowLeft className="h-5 w-5" /></Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold">{other?.display_name ?? t("Conversation", "Usapan")}</h1>
          <p className="text-xs text-muted">{other?.role === "professional" ? t("Professional", "Propesyonal") : t("Parent", "Magulang")}</p>
        </div>
      </div>
      {linked && (
        <Link href={me.role === "professional" ? "/pro?tab=bookings" : "/specialists/appointments"} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 text-sm shadow-[var(--shadow-soft)]">
          <span>📅 {phTime(linked.starts_at, lang, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {linked.mode === "online" ? "Online" : t("In person", "Personal")}</span>
          <Badge tone={BOOKING_STATUS[linked.status]?.tone ?? "gray"}>{BOOKING_STATUS[linked.status]?.label[lang] ?? linked.status}</Badge>
        </Link>
      )}
      <ThreadClient lang={lang} conversationId={id} userId={user.id} otherId={other?.user_id ?? null} otherName={other?.display_name ?? ""}
        otherLastRead={other?.last_read_at ?? null} archived={me.archived} iBlocked={iBlocked} initial={messages} bookingId={linked?.id ?? null} canSend={canSend} />
    </div>
  );
}
