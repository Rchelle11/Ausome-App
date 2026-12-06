"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MoreHorizontal, Send } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { blockUser, deleteGroupMessage, markGroupRead, removeGroupMessage, reportContent, sendGroupMessage } from "@/lib/actions/community";
import { REPORT_REASONS, type ReportReason } from "@/lib/community/text";
import { Button, Dropdown, Modal, Spinner, useToast } from "@/components/ui";
import { cn } from "@/lib/utils";
import { CHAT_SELECT, toChatMsg, type ChatMsg, type ChatRow } from "@/lib/community/chat";

const PAGE = 40;
const TONES = ["from-[#cbbdf6] to-[#a99aef]", "from-[#f9c9df] to-[#f3a6c8]", "from-[#bfe3cf] to-[#8fd0ad]", "from-[#c4dcfb] to-[#93bdf3]", "from-[#ffe0b8] to-[#ffc98a]"];
const tone = (id: string) => TONES[[...id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % TONES.length];

/**
 * A group's chat, like a Messenger group: every active member of the group is in it.
 * Access is decided by row-level security; Realtime only delivers rows the member may read.
 */
export function GroupChat({ lang, groupId, groupName, userId, canSend, needsPlus, isModerator, initial, hasMore: initialHasMore }: {
  lang: Lang; groupId: string; groupName: string; userId: string; canSend: boolean; needsPlus: boolean; isModerator: boolean;
  initial: ChatMsg[]; hasMore: boolean;
}) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const toast = useToast();
  const [msgs, setMsgs] = useState<ChatMsg[]>(initial);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [reporting, setReporting] = useState<ChatMsg | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const names = useRef(new Map(initial.map((m) => [m.author_id, m.name])));

  const markRead = useCallback(() => { markGroupRead(groupId); }, [groupId]);
  useEffect(() => { markRead(); }, [markRead]);

  // Keep the newest message in view unless the reader scrolled up
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);

  useEffect(() => {
    const supabase = createClient();
    const nameOf = async (uid: string) => {
      const known = names.current.get(uid);
      if (known) return known;
      const { data } = await supabase.from("community_members").select("display_name").eq("user_id", uid).maybeSingle();
      const n = data?.display_name ?? "Member";
      names.current.set(uid, n);
      return n;
    };
    const channel = supabase.channel(`group-chat:${groupId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_group_messages", filter: `group_id=eq.${groupId}` }, async (payload) => {
        const r = payload.new as Omit<ChatMsg, "name">;
        const name = await nameOf(r.author_id);
        setMsgs((cur) => (cur.some((x) => x.id === r.id) ? cur : [...cur, { ...r, name }]));
        if (r.author_id !== userId) markGroupRead(groupId);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "community_group_messages", filter: `group_id=eq.${groupId}` }, (payload) => {
        const r = payload.new as Omit<ChatMsg, "name">;
        setMsgs((cur) => cur.map((x) => (x.id === r.id ? { ...x, body: r.body, status: r.status, deleted_at: r.deleted_at } : x)));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [groupId, userId]);

  const loadOlder = async () => {
    const oldest = msgs[0]; if (!oldest) return;
    setLoadingOlder(true);
    const el = scrollRef.current; const before = el?.scrollHeight ?? 0;
    const { data } = await createClient().from("community_group_messages").select(CHAT_SELECT)
      .eq("group_id", groupId).lt("created_at", oldest.created_at).order("created_at", { ascending: false }).limit(PAGE);
    const older = ((data ?? []) as unknown as ChatRow[]).map(toChatMsg).reverse();
    older.forEach((m) => names.current.set(m.author_id, m.name));
    stickToBottom.current = false;
    setMsgs((cur) => [...older, ...cur]);
    setHasMore(older.length === PAGE);
    setLoadingOlder(false);
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - before; });
  };

  const send = async () => {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    const r = await sendGroupMessage(groupId, text);
    setSending(false);
    if (!r.ok) { toast(r.error, "error"); return; }
    setBody("");
    stickToBottom.current = true;
    if (r.data) {
      const me = names.current.get(userId) ?? t("You", "Ikaw");
      setMsgs((cur) => (cur.some((x) => x.id === r.data!.id) ? cur : [...cur,
        { id: r.data!.id, author_id: userId, kind: "text", body: text, status: "published", deleted_at: null, created_at: r.data!.created_at, name: me }]));
    }
  };

  const fmtTime = (iso: string) => new Intl.DateTimeFormat(fil ? "fil-PH" : "en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const fmtDay = (iso: string) => new Intl.DateTimeFormat(fil ? "fil-PH" : "en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" }).format(new Date(iso));
  const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(iso));

  const visible = msgs.filter((m) => !hidden.has(m.author_id));
  let lastDay = "";

  return (
    <section className="flex flex-col overflow-hidden rounded-[1.75rem] border border-white bg-gradient-to-b from-[#f6f2ff] to-white shadow-[var(--shadow-soft)]"
      aria-label={t(`${groupName} group chat`, `Group chat ng ${groupName}`)}>
      <div ref={scrollRef} className="h-[58vh] min-h-[22rem] overflow-y-auto overscroll-contain px-3 py-4 sm:px-5"
        onScroll={(e) => { const el = e.currentTarget; stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
        {hasMore && (
          <div className="mb-3 text-center">
            <button type="button" className="btn-soft min-h-9 px-4 text-xs" disabled={loadingOlder} onClick={loadOlder}>
              {loadingOlder && <Spinner />}{t("Load earlier messages", "Ipakita ang mas naunang mensahe")}
            </button>
          </div>
        )}
        {visible.length === 0 && (
          <p className="mt-16 text-center text-sm text-muted">{t("No messages yet. Say hello to the group! 👋", "Wala pang mensahe. Bumati sa grupo! 👋")}</p>
        )}
        <ol className="space-y-1" aria-live="polite">
          {visible.map((m, i) => {
            const dk = dayKey(m.created_at);
            const showDay = dk !== lastDay; lastDay = dk;
            if (m.kind !== "text") {
              return (
                <li key={m.id}>
                  {showDay && <DayLabel text={fmtDay(m.created_at)} />}
                  <p className="my-2 text-center"><span className="inline-block rounded-full bg-white/80 px-3 py-1 text-xs text-muted shadow-sm">
                    {m.kind === "joined" ? `👋 ${t(`${m.name} joined the group`, `Sumali si ${m.name} sa grupo`)}` : t(`${m.name} left the group`, `Umalis si ${m.name} sa grupo`)}
                  </span></p>
                </li>
              );
            }
            const mine = m.author_id === userId;
            const prev = visible[i - 1];
            const next = visible[i + 1];
            const firstOfRun = showDay || !prev || prev.kind !== "text" || prev.author_id !== m.author_id;
            const lastOfRun = !next || next.kind !== "text" || next.author_id !== m.author_id || dayKey(next.created_at) !== dk;
            const gone = !!m.deleted_at || m.status === "removed";
            const items = gone ? [] : mine
              ? [{ label: t("Delete message", "Burahin ang mensahe"), danger: true, onSelect: async () => {
                  if (!confirm(t("Delete this message for everyone?", "Burahin ang mensaheng ito para sa lahat?"))) return;
                  const r = await deleteGroupMessage(m.id);
                  if (!r.ok) toast(r.error, "error");
                  else setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...x, body: "Message deleted", deleted_at: new Date().toISOString() } : x)));
                } }]
              : [
                  { label: t("Report", "I-report"), onSelect: () => setReporting(m) },
                  { label: t(`Block ${m.name}`, `I-block si ${m.name}`), danger: true, onSelect: async () => {
                    if (!confirm(t(`Block ${m.name}? You won't see each other's posts or messages in Parent Circle.`, `I-block si ${m.name}? Hindi na ninyo makikita ang post at mensahe ng isa't isa sa Parent Circle.`))) return;
                    const r = await blockUser(m.author_id);
                    if (!r.ok) toast(r.error, "error"); else { setHidden((h) => new Set(h).add(m.author_id)); toast(t("Blocked", "Na-block")); }
                  } },
                  ...(isModerator ? [{ label: t("Remove (moderator)", "Alisin (moderator)"), danger: true, onSelect: async () => {
                    const reason = prompt(t("Reason for removing this message:", "Dahilan ng pag-alis sa mensahe:"));
                    if (reason === null) return;
                    const r = await removeGroupMessage(m.id, reason);
                    if (!r.ok) toast(r.error, "error");
                    else setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...x, status: "removed", body: "Removed by a moderator" } : x)));
                  } }] : []),
                ];
            return (
              <li key={m.id} className={cn(firstOfRun && i > 0 && "pt-2")}>
                {showDay && <DayLabel text={fmtDay(m.created_at)} />}
                {firstOfRun && !mine && <p className="mb-0.5 ml-11 text-xs font-semibold text-muted">{m.name}</p>}
                <div className={cn("group flex items-end gap-2", mine ? "justify-end" : "justify-start")}>
                  {!mine && (lastOfRun
                    ? <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-bold text-white shadow-sm", tone(m.author_id))} aria-hidden>{m.name.charAt(0).toUpperCase()}</span>
                    : <span className="w-9 shrink-0" aria-hidden />)}
                  {mine && items.length > 0 && <MsgMenu items={items} label={t("Message options", "Mga opsyon sa mensahe")} />}
                  <div className={cn("max-w-[78%] px-3.5 py-2 text-[15px] leading-snug shadow-sm",
                    mine ? "rounded-[1.25rem] rounded-br-md bg-gradient-to-br from-[#8874d6] to-[#6e5ac4] text-white"
                      : "rounded-[1.25rem] rounded-bl-md bg-white text-ink",
                    gone && "italic opacity-70")}>
                    <p className="whitespace-pre-wrap break-words">
                      {m.status === "removed" ? t("Removed by a moderator", "Inalis ng moderator") : m.deleted_at ? t("Message deleted", "Binura ang mensahe") : m.body}
                    </p>
                    {lastOfRun && <p className={cn("mt-0.5 text-right text-[10px]", mine ? "text-white/80" : "text-muted")}>{fmtTime(m.created_at)}</p>}
                  </div>
                  {!mine && items.length > 0 && <MsgMenu items={items} label={t("Message options", "Mga opsyon sa mensahe")} />}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="border-t border-line/70 bg-white/90 p-3">
        {needsPlus ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-lavender-soft p-3 text-sm">
            <p>{t("You can read the chat. Sending messages is part of LittleSteps Plus.", "Nababasa mo ang chat. Bahagi ng LittleSteps Plus ang pagpapadala ng mensahe.")}</p>
            <Link href="/billing" className="btn-primary min-h-10">{t("Upgrade to Plus", "Mag-upgrade sa Plus")}</Link>
          </div>
        ) : !canSend ? (
          <p className="rounded-2xl bg-cream p-3 text-sm text-muted">{t("Your Parent Circle account is paused, so you can't send messages right now.", "Naka-pause ang Parent Circle account mo kaya hindi ka muna makakapagpadala.")}</p>
        ) : (
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={1}
              className="input max-h-36 min-h-12 flex-1 resize-none rounded-[1.5rem] py-3"
              placeholder={t(`Message ${groupName}…`, `Mensahe sa ${groupName}…`)} aria-label={t("Message", "Mensahe")}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
            <button type="submit" disabled={!body.trim() || sending} aria-label={t("Send", "Ipadala")}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8874d6] to-[#6e5ac4] text-white shadow-md transition active:scale-95 disabled:opacity-50">
              {sending ? <Spinner /> : <Send className="h-5 w-5" />}
            </button>
          </form>
        )}
        <p className="mt-2 text-center text-[11px] text-muted">{t("Be kind. No diagnoses, medicine doses or phone numbers. In an emergency call 911.", "Maging mabait. Bawal ang diagnosis, dosis ng gamot o numero ng telepono. Kung emergency, tumawag sa 911.")}</p>
      </div>

      {reporting && <ReportChat lang={lang} msg={reporting} groupName={groupName} onClose={() => setReporting(null)} />}
    </section>
  );
}

function DayLabel({ text }: { text: string }) {
  return <p className="my-3 text-center text-[11px] font-bold uppercase tracking-wide text-muted">{text}</p>;
}

function MsgMenu({ items, label }: { items: { label: string; onSelect: () => void; danger?: boolean }[]; label: string }) {
  return (
    <div className="opacity-60 transition hover:opacity-100 focus-within:opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
      <Dropdown label={label} icon={<MoreHorizontal className="h-4 w-4" />} items={items} buttonClassName="h-8 w-8 min-h-0" />
    </div>
  );
}

function ReportChat({ lang, msg, groupName, onClose }: { lang: Lang; msg: ChatMsg; groupName: string; onClose: () => void }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason>("harassment");
  const [busy, setBusy] = useState(false);
  return (
    <Modal open onClose={onClose} title={t("Report this message", "I-report ang mensahe")}>
      <div className="space-y-3">
        <p className="rounded-xl bg-lavender-soft/60 p-2 text-sm">“{msg.body.slice(0, 200)}”</p>
        <p className="text-xs text-muted">{t("A LittleSteps moderator will review it. The member is not told who reported.", "Susuriin ito ng moderator ng LittleSteps. Hindi sasabihin sa miyembro kung sino ang nag-report.")}</p>
        <fieldset className="space-y-1">
          <legend className="label">{t("Reason", "Dahilan")}</legend>
          {(Object.keys(REPORT_REASONS) as ReportReason[]).map((k) => (
            <label key={k} className="flex min-h-10 items-center gap-2 text-sm">
              <input type="radio" name="chat-reason" checked={reason === k} onChange={() => setReason(k)} className="h-4 w-4 accent-[var(--color-lavender-strong)]" />{REPORT_REASONS[k][lang]}
            </label>
          ))}
        </fieldset>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t("Cancel", "Kanselahin")}</Button>
          <Button variant="danger" loading={busy} onClick={async () => {
            setBusy(true);
            const r = await reportContent({ userId: msg.author_id, reason, details: `Group chat "${groupName}" (${msg.id}): ${msg.body.slice(0, 800)}` });
            setBusy(false);
            if (!r.ok) { toast(r.error, "error"); return; }
            toast(t("Thank you. Our team will review it.", "Salamat. Susuriin ito ng aming team.")); onClose();
          }}>{t("Send report", "Ipadala ang report")}</Button>
        </div>
      </div>
    </Modal>
  );
}
