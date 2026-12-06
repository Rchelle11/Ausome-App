"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Alert, Spinner, useToast } from "@/components/ui";
import { addComment, blockUser, deleteComment, toggleReaction, updateComment } from "@/lib/actions/community";
import { screenText } from "@/lib/community/screen";
import { SCREEN_REASONS, type CommunityText, type ReactionKind } from "@/lib/community/text";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AuthorLine } from "./PostCard";
import { ReportDialog } from "./ReportDialog";

export type CommentView = {
  id: string; body: string; status: string; note: string | null; isSeed: boolean; authorId: string; isMine: boolean;
  authorName: string; profession: string | null; specialistId?: string | null; founding?: boolean; when: string; edited: boolean;
  counts: Record<"love" | "helpful", number>; mine: ReactionKind[];
};

function Comment({ c, lang, t, canInteract }: { c: CommentView; lang: Lang; t: CommunityText; canInteract: boolean }) {
  const fil = lang === "fil";
  const router = useRouter();
  const toast = useToast();
  const [mine, setMine] = useState(c.mine);
  const [counts, setCounts] = useState(c.counts);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(c.body);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);

  const react = async (kind: "love" | "helpful") => {
    const on = !mine.includes(kind);
    setMine((m) => (on ? [...m, kind] : m.filter((k) => k !== kind)));
    setCounts((x) => ({ ...x, [kind]: x[kind] + (on ? 1 : -1) }));
    const r = await toggleReaction({ commentId: c.id }, kind);
    if (!r.ok) { toast(r.error, "error"); router.refresh(); }
  };
  const save = async () => {
    setBusy(true);
    const r = await updateComment(c.id, draft);
    setBusy(false);
    if (!r.ok) { toast(r.error, "error"); return; }
    setEditing(false);
    if (r.data?.status === "pending_review") toast(t.pending);
    router.refresh();
  };
  const remove = async () => {
    if (!window.confirm(fil ? "Burahin ang komentong ito?" : "Delete this comment?")) return;
    const r = await deleteComment(c.id);
    if (!r.ok) toast(r.error, "error"); else router.refresh();
  };
  const block = async () => {
    if (!window.confirm(fil ? `I-block si ${c.authorName}?` : `Block ${c.authorName}?`)) return;
    const r = await blockUser(c.authorId);
    if (!r.ok) toast(r.error, "error"); else { toast(fil ? "Na-block" : "Blocked"); router.refresh(); }
  };

  return (
    <li className={cn("rounded-2xl p-4", c.profession ? "bg-sky/60" : "bg-cream")}>
      <AuthorLine name={c.authorName} profession={c.profession} specialistId={c.specialistId} founding={c.founding} lang={lang} t={t} when={c.when} edited={c.edited} />
      {c.status === "pending_review" && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-1.5 text-xs text-amber-900">⏳ {t.pending}{c.note && SCREEN_REASONS[c.note] ? ` (${SCREEN_REASONS[c.note][lang]})` : ""}</p>}
      {c.status === "removed" && <p className="mt-2 rounded-xl bg-red-50 px-3 py-1.5 text-xs text-red-800">{t.removed}</p>}
      {editing ? (
        <div className="mt-2 space-y-2">
          <textarea className="input min-h-24" value={draft} maxLength={3000} onChange={(e) => setDraft(e.target.value)} aria-label={t.edit} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost min-h-9" onClick={() => setEditing(false)}>{t.cancel}</button>
            <button type="button" className="btn-primary min-h-9" disabled={busy || !draft.trim()} onClick={save}>{busy && <Spinner />}{fil ? "I-save" : "Save"}</button>
          </div>
        </div>
      ) : <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed">{c.body}</p>}
      {c.profession && <p className="mt-1 text-xs text-muted">{t.proNote}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-1 text-sm">
        {c.status === "published" && (["helpful", "love"] as const).map((k) => (
          <button key={k} type="button" disabled={!canInteract} onClick={() => react(k)} aria-pressed={mine.includes(k)}
            className={cn("inline-flex min-h-8 items-center gap-1 rounded-full px-2.5", mine.includes(k) ? "bg-lavender-soft font-semibold text-lavender-dark" : "hover:bg-white")}>
            <span aria-hidden>{k === "helpful" ? "💡" : "❤️"}</span>{k === "helpful" ? t.reactHelpful : t.reactLove}{counts[k] > 0 && ` · ${counts[k]}`}
          </button>
        ))}
        <span className="ml-auto flex gap-1 text-xs">
          {c.isMine ? (
            <>
              {c.status !== "removed" && <button type="button" className="rounded-full px-2.5 py-1 hover:bg-white" onClick={() => setEditing(true)}>{t.edit}</button>}
              <button type="button" className="rounded-full px-2.5 py-1 text-red-700 hover:bg-white" onClick={remove}>{t.delete}</button>
            </>
          ) : (
            <>
              <button type="button" className="rounded-full px-2.5 py-1 text-muted hover:bg-white" onClick={() => setReporting(true)}>{t.report}</button>
              <button type="button" className="rounded-full px-2.5 py-1 text-muted hover:bg-white" onClick={block}>{t.block}</button>
            </>
          )}
        </span>
      </div>
      <ReportDialog open={reporting} onClose={() => setReporting(false)} lang={lang} target={{ commentId: c.id }} />
    </li>
  );
}

export function Comments({ postId, comments, lang, t, isQuestion, canComment, closedReason }: {
  postId: string; comments: CommentView[]; lang: Lang; t: CommunityText; isQuestion: boolean; canComment: boolean; closedReason?: string;
}) {
  const fil = lang === "fil";
  const router = useRouter();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const warning = useMemo(() => screenText(body), [body]);

  const send = async () => {
    setBusy(true);
    const r = await addComment(postId, body);
    setBusy(false);
    if (!r.ok) { toast(r.error, "error"); return; }
    setBody("");
    toast(r.data?.status === "pending_review" ? t.pending : (fil ? "Naipadala!" : "Sent!"));
    router.refresh();
  };

  return (
    <section id="comments" className="space-y-3">
      <h2 className="h2">{isQuestion ? t.replies : t.comments} ({comments.filter((c) => c.status === "published").length})</h2>
      {isQuestion && <Alert tone="info">💬 {t.personalExperience}</Alert>}
      {comments.length > 0 && <ul className="space-y-2">{comments.map((c) => <Comment key={c.id} c={c} lang={lang} t={t} canInteract={canComment} />)}</ul>}
      {canComment ? (
        <div className="card space-y-2 p-4">
          <label className="sr-only" htmlFor="new-comment">{t.reply}</label>
          <textarea id="new-comment" className="input min-h-24" maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={isQuestion ? t.writeAnswer : t.writeComment} />
          {warning && <Alert tone="warn">{fil ? "Ang sagot mo ay " : "Your reply "}{SCREEN_REASONS[warning]?.[lang]}. {fil ? "Susuriin muna ito ng moderator." : "A moderator will review it before others see it."}</Alert>}
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted">{fil ? "Magbahagi ng karanasan, hindi diagnosis." : "Share experiences, not diagnoses."}</p>
            <button type="button" className="btn-primary" disabled={busy || !body.trim()} onClick={send}>{busy && <Spinner />}{t.send}</button>
          </div>
        </div>
      ) : closedReason ? <p className="text-sm text-muted">{closedReason}</p> : null}
    </section>
  );
}
