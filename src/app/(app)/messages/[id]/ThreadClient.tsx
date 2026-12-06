"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Flag, MoreVertical, Paperclip, Send, Trash2, X } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { archiveConversation, blockMessages, deleteMessage, markConversationRead, reportMessage, sendMessage } from "@/lib/actions/messages";
import { REPORT_REASONS, SAFETY_NOTICE, type ReportReason } from "@/lib/messages/text";
import { Button, Dropdown, Modal, Spinner, useToast } from "@/components/ui";
import { cn } from "@/lib/utils";

type Att = { id: string; path: string; name: string; mime: string | null };
export type Msg = { id: string; sender_id: string | null; body: string; created_at: string; deleted_at: string | null; booking_id: string | null; attachments: Att[] };

const ALLOWED = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
const MAX = 10 * 1024 * 1024;

export function ThreadClient({ lang, conversationId, userId, otherId, otherName, otherLastRead, archived, iBlocked, initial, bookingId, canSend = true }: {
  lang: Lang; conversationId: string; userId: string; otherId: string | null; otherName: string; otherLastRead: string | null;
  archived: boolean; iBlocked: boolean; initial: Msg[]; bookingId: string | null; canSend?: boolean;
}) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const toast = useToast();
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [seenAt, setSeenAt] = useState<string | null>(otherLastRead);
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [reporting, setReporting] = useState<Msg | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const markRead = useCallback(() => { markConversationRead(conversationId).then(() => router.refresh()); }, [conversationId, router]);

  useEffect(() => { markRead(); }, [markRead]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  // Realtime: new messages, deletions and read receipts. RLS decides what each user receives.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`conv:${conversationId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, async (payload) => {
        const m = payload.new as Omit<Msg, "attachments">;
        const { data } = await supabase.from("message_attachments").select("id,storage_path,file_name,mime_type").eq("message_id", m.id);
        const attachments: Att[] = (data ?? []).map((a) => ({ id: a.id, path: a.storage_path, name: a.file_name, mime: a.mime_type }));
        setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, { ...m, attachments }]));
        if (m.sender_id !== userId) markConversationRead(conversationId);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, (payload) => {
        const m = payload.new as Omit<Msg, "attachments">;
        setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...x, body: m.body, deleted_at: m.deleted_at, attachments: m.deleted_at ? [] : x.attachments } : x)));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_participants", filter: `conversation_id=eq.${conversationId}` }, (payload) => {
        const p = payload.new as { user_id: string; last_read_at: string | null };
        if (p.user_id !== userId) setSeenAt(p.last_read_at);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [conversationId, userId]);

  const send = async () => {
    const text = body.trim();
    if (!text && !file) return;
    setSending(true);
    let attachment: { path: string; name: string; mime: (typeof ALLOWED)[number]; size: number } | undefined;
    if (file) {
      if (!ALLOWED.includes(file.type as (typeof ALLOWED)[number]) || file.size > MAX) {
        setSending(false); toast(t("Attach a PDF or photo up to 10 MB.", "Mag-attach ng PDF o larawan na hanggang 10 MB."), "error"); return;
      }
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
      const path = `${conversationId}/${crypto.randomUUID()}-${safe}`;
      const { error } = await createClient().storage.from("message-attachments").upload(path, file, { contentType: file.type, upsert: false });
      if (error) { setSending(false); toast(t("The file couldn't be uploaded.", "Hindi na-upload ang file."), "error"); return; }
      attachment = { path, name: file.name.slice(0, 200), mime: file.type as (typeof ALLOWED)[number], size: file.size };
    }
    const r = await sendMessage({ conversationId, body: text, bookingId: bookingId ?? undefined, attachment });
    setSending(false);
    if (!r.ok) { toast(r.error, "error"); return; }
    setBody(""); setFile(null); if (fileRef.current) fileRef.current.value = "";
    // Show it right away; Realtime will not duplicate it.
    if (r.data) {
      const { data } = await createClient().from("messages").select("id,sender_id,body,created_at,deleted_at,booking_id").eq("id", r.data.id).maybeSingle();
      if (data) setMsgs((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, { ...data, attachments: attachment ? [{ id: "local", path: attachment.path, name: attachment.name, mime: attachment.mime }] : [] }]));
    }
  };

  const lastMine = [...msgs].reverse().find((m) => m.sender_id === userId);
  const seen = !!(lastMine && seenAt && Date.parse(seenAt) >= Date.parse(lastMine.created_at));

  let lastDay = "";
  const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(iso));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted">{SAFETY_NOTICE[lang]}</p>
        <Dropdown label={t("Conversation options", "Mga opsyon")} icon={<MoreVertical className="h-5 w-5" />} items={[
          { label: archived ? t("Move to inbox", "Ibalik sa inbox") : t("Archive", "I-archive"),
            onSelect: async () => { const r = await archiveConversation(conversationId, !archived); if (!r.ok) toast(r.error, "error"); else { toast(t("Updated", "Na-update")); router.push("/messages"); } } },
          ...(otherId ? [{ label: iBlocked ? t("Unblock", "I-unblock") : t("Block messages", "I-block ang mensahe"), danger: !iBlocked,
            onSelect: async () => {
              if (!iBlocked && !confirm(t(`Block messages from ${otherName}? Neither of you will be able to send messages until you unblock.`, `I-block ang mensahe mula kay ${otherName}? Hindi kayo makakapagpadala hangga't hindi mo ina-unblock.`))) return;
              const r = await blockMessages(otherId, !iBlocked); if (!r.ok) toast(r.error, "error"); else { toast(t("Updated", "Na-update")); router.refresh(); }
            } }] : []),
        ]} />
      </div>

      <div className="card flex min-h-[50vh] flex-col gap-2 p-3 sm:p-4" aria-live="polite">
        {msgs.length === 0 && <p className="m-auto text-sm text-muted">{t("Say hello and share what you'd like to ask.", "Bumati at ibahagi ang gusto mong itanong.")}</p>}
        {msgs.map((m) => {
          const mine = m.sender_id === userId;
          const dk = dayKey(m.created_at);
          const showDay = dk !== lastDay; lastDay = dk;
          return (
            <div key={m.id}>
              {showDay && <p className="my-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted">{new Intl.DateTimeFormat(fil ? "fil-PH" : "en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" }).format(new Date(m.created_at))}</p>}
              <div className={cn("group flex items-end gap-1", mine ? "justify-end" : "justify-start")}>
                {!m.deleted_at && (
                  <button type="button" className={cn("icon-btn h-9 w-9 text-muted opacity-60 hover:opacity-100", mine ? "order-first" : "order-last")}
                    aria-label={mine ? t("Delete message", "Burahin ang mensahe") : t("Report message", "I-report ang mensahe")}
                    onClick={async () => {
                      if (mine) {
                        if (!confirm(t("Delete this message?", "Burahin ang mensaheng ito?"))) return;
                        const r = await deleteMessage(m.id); if (!r.ok) toast(r.error, "error");
                        else setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...x, body: "Message deleted", deleted_at: new Date().toISOString(), attachments: [] } : x)));
                      } else setReporting(m);
                    }}>
                    {mine ? <Trash2 className="h-4 w-4" /> : <Flag className="h-4 w-4" />}
                  </button>
                )}
                <div className={cn("max-w-[80%] rounded-2xl px-3 py-2 text-sm", mine ? "rounded-br-md bg-lavender-strong text-white" : "rounded-bl-md bg-lavender-soft text-ink", m.deleted_at && "italic opacity-70")}>
                  <p className="whitespace-pre-wrap break-words">{m.deleted_at ? (m.body === "Message deleted" ? t("Message deleted", "Binura ang mensahe") : m.body) : m.body}</p>
                  {m.attachments.map((a) => <Attachment key={a.id} att={a} mine={mine} lang={lang} />)}
                  <p className={cn("mt-1 text-[10px]", mine ? "text-white/80" : "text-muted")}>{new Intl.DateTimeFormat(fil ? "fil-PH" : "en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }).format(new Date(m.created_at))}</p>
                </div>
              </div>
            </div>
          );
        })}
        {seen && <p className="text-right text-[11px] text-muted">{t("Seen", "Nakita na")}</p>}
        <div ref={endRef} />
      </div>

      {!canSend ? (
        <div className="card flex flex-wrap items-center justify-between gap-3 bg-lavender-soft p-3 text-sm">
          <p>{t("Your messages are saved. Sending new messages to professionals is part of LittleSteps Plus.", "Naka-save ang mga mensahe mo. Bahagi ng LittleSteps Plus ang pagpapadala ng bagong mensahe sa propesyonal.")}</p>
          <Link href="/billing" className="btn-primary">{t("Upgrade to Plus", "Mag-upgrade sa Plus")}</Link>
        </div>
      ) : iBlocked ? (
        <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">{t("You blocked messages in this conversation. Unblock from the menu to send again.", "Na-block mo ang mensahe dito. I-unblock sa menu para makapagpadala ulit.")}</p>
      ) : (
        <form className="card flex flex-col gap-2 p-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
          {file && (
            <p className="flex items-center gap-2 rounded-xl bg-lavender-soft/60 px-3 py-2 text-sm">
              <Paperclip className="h-4 w-4" /><span className="min-w-0 flex-1 truncate">{file.name}</span>
              <button type="button" className="icon-btn h-8 w-8" aria-label={t("Remove file", "Alisin ang file")} onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }}><X className="h-4 w-4" /></button>
            </p>
          )}
          <div className="flex items-end gap-2">
            <label className="icon-btn h-11 w-11 shrink-0 cursor-pointer" title={t("Attach a PDF or photo", "Mag-attach ng PDF o larawan")}>
              <Paperclip className="h-5 w-5" /><span className="sr-only">{t("Attach a file", "Mag-attach ng file")}</span>
              <input ref={fileRef} type="file" accept=".pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} rows={2} className="input min-h-11 flex-1 resize-y"
              placeholder={t("Write a message…", "Sumulat ng mensahe…")} aria-label={t("Message", "Mensahe")}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } }} />
            <Button type="submit" loading={sending} disabled={!body.trim() && !file} aria-label={t("Send", "Ipadala")}><Send className="h-4 w-4" /><span className="hidden sm:inline">{t("Send", "Ipadala")}</span></Button>
          </div>
          <p className="text-[11px] text-muted">{t("Don't share passwords or payment card details. For urgent concerns, call your clinic or 911.", "Huwag magbahagi ng password o detalye ng card. Kung apurahan, tumawag sa clinic o 911.")}</p>
        </form>
      )}

      {reporting && <ReportDialog lang={lang} msg={reporting} onClose={() => setReporting(null)} />}
    </div>
  );
}

function Attachment({ att, mine, lang }: { att: Att; mine: boolean; lang: Lang }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    createClient().storage.from("message-attachments").createSignedUrl(att.path, 600).then(({ data }) => { if (live) setUrl(data?.signedUrl ?? null); });
    return () => { live = false; };
  }, [att.path]);
  if (!url) return <p className="mt-1 flex items-center gap-1 text-xs"><Spinner />{att.name}</p>;
  if (att.mime?.startsWith("image/")) {
    // eslint-disable-next-line @next/next/no-img-element
    return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={att.name} className="mt-2 max-h-56 rounded-xl object-cover" /></a>;
  }
  return <a href={url} target="_blank" rel="noreferrer" className={cn("mt-2 flex items-center gap-1 underline", mine ? "text-white" : "text-lavender-dark")}><Paperclip className="h-4 w-4" />{att.name}{lang === "fil" ? " (buksan)" : " (open)"}</a>;
}

function ReportDialog({ lang, msg, onClose }: { lang: Lang; msg: Msg; onClose: () => void }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason>("inappropriate");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal open onClose={onClose} title={t("Report this message", "I-report ang mensahe")}>
      <div className="space-y-3">
        <p className="rounded-xl bg-lavender-soft/60 p-2 text-sm">“{msg.body.slice(0, 200)}”</p>
        <p className="text-xs text-muted">{t("A LittleSteps moderator will review only this message and the few before it. The other person is not told who reported.", "Ang moderator ng LittleSteps ay titingin lamang sa mensaheng ito at sa ilang nauna. Hindi sasabihin sa kausap kung sino ang nag-report.")}</p>
        <fieldset className="space-y-1">
          <legend className="label">{t("Reason", "Dahilan")}</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r.key} className="flex min-h-10 items-center gap-2 text-sm">
              <input type="radio" name="reason" checked={reason === r.key} onChange={() => setReason(r.key)} className="h-4 w-4 accent-[var(--color-lavender-strong)]" />{r[lang]}
            </label>
          ))}
        </fieldset>
        <div><label className="label" htmlFor="rep-d">{t("Details (optional)", "Detalye (opsyonal)")}</label>
          <textarea id="rep-d" className="input min-h-16" maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} /></div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t("Cancel", "Kanselahin")}</Button>
          <Button variant="danger" loading={busy} onClick={async () => {
            setBusy(true); const r = await reportMessage(msg.id, reason, details); setBusy(false);
            if (!r.ok) { toast(r.error, "error"); return; }
            toast(t("Thank you. Our team will review it.", "Salamat. Susuriin ito ng aming team.")); onClose();
          }}>{t("Send report", "Ipadala ang report")}</Button>
        </div>
      </div>
    </Modal>
  );
}
