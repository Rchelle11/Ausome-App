"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BadgeCheck, Bookmark, MessageCircle, MoreHorizontal } from "lucide-react";
import { Badge, Spinner, useToast } from "@/components/ui";
import { blockUser, deletePost, toggleReaction, toggleSave, updatePost } from "@/lib/actions/community";
import { PROFESSIONS, REACTIONS, SCREEN_REASONS, type CommunityText, type ReactionKind } from "@/lib/community/text";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ReportDialog } from "./ReportDialog";

export type PostView = {
  id: string; title: string | null; body: string; type: "post" | "question" | "professional"; status: string; note: string | null; isSeed: boolean;
  createdAt: string; editedAt: string | null; authorId: string; isMine: boolean; authorName: string; profession: string | null; specialistId?: string | null; founding?: boolean;
  category: { slug: string; name_en: string; name_fil: string; emoji: string } | null;
  group: { slug: string; name_en: string; name_fil: string; emoji: string } | null;
  commentCount: number; counts: Record<ReactionKind, number>; mine: ReactionKind[]; saved: boolean; imageUrl: string | null;
  when: string;
};

export function AuthorLine({ name, profession, lang, t, when, edited, specialistId, founding }: {
  name: string; profession: string | null; lang: Lang; t: CommunityText; when: string; edited?: boolean; specialistId?: string | null; founding?: boolean;
}) {
  const label = PROFESSIONS[profession as keyof typeof PROFESSIONS]?.[lang] ?? profession;
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink to-lavender-soft text-sm font-extrabold text-[#8a3d63] ring-2 ring-white shadow-[var(--shadow-soft)]" aria-hidden>{name[0]?.toUpperCase()}</span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
          <span className="truncate">{name}</span>
          {profession && (specialistId ? (
            <Link href={`/specialists/${specialistId}`} className="pill bg-sky text-[#2f5d80] hover:underline" title={lang === "fil" ? "Tingnan ang listing" : "View listing"}>
              <BadgeCheck className="h-3.5 w-3.5" />{label}
            </Link>
          ) : (
            <span className="pill bg-sky text-[#2f5d80]" title={t.verified}>
              <BadgeCheck className="h-3.5 w-3.5" />{label}
            </span>
          ))}
          {profession && founding && <span className="pill bg-cream text-amber-900">★ {lang === "fil" ? "Founding" : "Founding"}</span>}
        </p>
        <p className="text-xs text-muted">{when}{edited ? ` · ${t.edited}` : ""}</p>
      </div>
    </div>
  );
}

export function PostCard({ post, lang, t, detail, categories, canInteract = true, startEditing }: {
  post: PostView; lang: Lang; t: CommunityText; detail?: boolean; startEditing?: boolean;
  categories?: { id: string; slug: string; name_en: string; name_fil: string; emoji: string }[];
  canInteract?: boolean;
}) {
  const fil = lang === "fil";
  const router = useRouter();
  const toast = useToast();
  const [counts, setCounts] = useState(post.counts);
  const [mine, setMine] = useState<ReactionKind[]>(post.mine);
  const [saved, setSaved] = useState(post.saved);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [editing, setEditing] = useState(!!(startEditing && detail && post.isMine));
  const [draft, setDraft] = useState({ title: post.title ?? "", body: post.body, category_id: "" });
  const [busy, setBusy] = useState(false);
  const live = post.status === "published";

  const react = async (kind: ReactionKind) => {
    const on = !mine.includes(kind);
    setMine((m) => (on ? [...m, kind] : m.filter((k) => k !== kind)));
    setCounts((c) => ({ ...c, [kind]: c[kind] + (on ? 1 : -1) }));
    const r = await toggleReaction({ postId: post.id }, kind);
    if (!r.ok) { toast(r.error, "error"); router.refresh(); }
  };
  const save = async () => {
    setSaved(!saved);
    const r = await toggleSave(post.id);
    if (!r.ok) { setSaved(saved); toast(r.error, "error"); } else toast(r.data?.saved ? (fil ? "Na-save" : "Saved") : (fil ? "Inalis sa naka-save" : "Removed from saved"));
  };
  const remove = async () => {
    if (!window.confirm(fil ? "Burahin ang post na ito? Hindi na ito maibabalik." : "Delete this post? This can't be undone.")) return;
    const r = await deletePost(post.id);
    if (!r.ok) { toast(r.error, "error"); return; }
    toast(fil ? "Nabura ang post" : "Post deleted");
    if (detail) router.push("/community"); else router.refresh();
  };
  const block = async () => {
    if (!window.confirm(fil ? `I-block si ${post.authorName}? Hindi na kayo makikita ang post at komento ng isa't isa.` : `Block ${post.authorName}? You won't see each other's posts or comments.`)) return;
    const r = await blockUser(post.authorId);
    if (!r.ok) { toast(r.error, "error"); return; }
    toast(fil ? "Na-block" : "Blocked");
    if (detail) router.push("/community"); else router.refresh();
  };
  const saveEdit = async () => {
    setBusy(true);
    const r = await updatePost(post.id, { title: draft.title || null, body: draft.body, category_id: draft.category_id || (categories?.find((c) => c.slug === post.category?.slug)?.id ?? null) });
    setBusy(false);
    if (!r.ok) { toast(r.error, "error"); return; }
    setEditing(false);
    toast(r.data?.status === "pending_review" ? t.pending : (fil ? "Na-update" : "Updated"));
    router.refresh();
  };

  const bodyText = post.body;
  return (
    <article className={cn("card ls-rise rounded-[1.75rem] p-4 transition-shadow hover:shadow-[var(--shadow-lift)] sm:p-5", post.type === "professional" && "ring-2 ring-sky", !live && "opacity-90")}>
      <header className="flex items-start justify-between gap-2">
        <AuthorLine name={post.authorName} profession={post.profession} specialistId={post.specialistId} founding={post.founding} lang={lang} t={t} when={post.when} edited={!!post.editedAt} />
        <div className="relative">
          <button type="button" className="btn-ghost h-9 min-h-0 w-9 px-0" aria-label={fil ? "Iba pang opsyon" : "More options"} aria-expanded={menu} onClick={() => setMenu(!menu)}><MoreHorizontal className="h-5 w-5" /></button>
          {menu && (
            <div className="absolute right-0 z-20 mt-1 w-44 rounded-2xl bg-white p-1.5 text-sm shadow-xl" onMouseLeave={() => setMenu(false)}>
              {post.isMine ? (
                <>
                  {post.status !== "removed" && <button type="button" className="w-full rounded-xl px-3 py-2 text-left hover:bg-lavender-soft" onClick={() => { setMenu(false); if (detail) setEditing(true); else router.push(`/community/post/${post.id}?edit=1`); }}>{t.edit}</button>}
                  <button type="button" className="w-full rounded-xl px-3 py-2 text-left text-red-700 hover:bg-red-50" onClick={() => { setMenu(false); remove(); }}>{t.delete}</button>
                </>
              ) : (
                <>
                  <button type="button" className="w-full rounded-xl px-3 py-2 text-left hover:bg-lavender-soft" onClick={() => { setMenu(false); setReporting(true); }}>{t.report}</button>
                  <button type="button" className="w-full rounded-xl px-3 py-2 text-left hover:bg-lavender-soft" onClick={() => { setMenu(false); block(); }}>{t.block} {post.authorName}</button>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {post.type === "question" && <Badge tone="amber">❓ {t.questionLabel}</Badge>}
        {post.type === "professional" && <Badge tone="sky">🩺 {t.proArticle}</Badge>}
        {post.category && <Link href={`/community?c=${post.category.slug}`}><Badge tone="lavender">{post.category.emoji} {fil ? post.category.name_fil : post.category.name_en}</Badge></Link>}
        {post.group && <Link href={`/community/groups/${post.group.slug}`}><Badge tone="sage">{post.group.emoji} {fil ? post.group.name_fil : post.group.name_en}</Badge></Link>}
        {post.isSeed && <Badge tone="gray">{t.sample}</Badge>}
      </div>

      {post.status === "pending_review" && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">⏳ {t.pending}{post.note && SCREEN_REASONS[post.note] ? ` (${fil ? "Dahilan" : "Why"}: ${SCREEN_REASONS[post.note][lang]})` : ""}</p>}
      {post.status === "removed" && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{t.removed}</p>}

      {editing ? (
        <div className="mt-3 space-y-2">
          {post.type !== "post" || post.title ? <input className="input" value={draft.title} maxLength={160} onChange={(e) => setDraft({ ...draft, title: e.target.value })} aria-label={fil ? "Pamagat" : "Title"} /> : null}
          <textarea className="input min-h-36" value={draft.body} maxLength={5000} onChange={(e) => setDraft({ ...draft, body: e.target.value })} aria-label={fil ? "Mensahe" : "Message"} />
          {categories && (
            <select className="input" value={draft.category_id || categories.find((c) => c.slug === post.category?.slug)?.id || ""} onChange={(e) => setDraft({ ...draft, category_id: e.target.value })} aria-label={fil ? "Kategorya" : "Category"}>
              <option value="">—</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.emoji} {fil ? c.name_fil : c.name_en}</option>)}
            </select>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setEditing(false)}>{t.cancel}</button>
            <button type="button" className="btn-primary" disabled={busy || !draft.body.trim()} onClick={saveEdit}>{busy && <Spinner />}{fil ? "I-save" : "Save"}</button>
          </div>
        </div>
      ) : (
        <Link href={`/community/post/${post.id}`} className={cn("mt-3 block", detail && "pointer-events-none")} tabIndex={detail ? -1 : undefined}>
          {post.title && <h3 className={cn("font-bold", detail ? "text-xl" : "text-lg")}>{post.title}</h3>}
          <p className={cn("mt-1 whitespace-pre-wrap text-[15px] leading-relaxed", !detail && "line-clamp-5")}>{bodyText}</p>
        </Link>
      )}

      {post.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.imageUrl} alt="" loading="lazy" className="mt-3 max-h-[28rem] w-full rounded-2xl bg-cream object-contain" />
      )}

      {post.type === "professional" && detail && <p className="mt-3 text-xs text-muted">{t.proNote}</p>}

      {live && (
        <footer className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
          {REACTIONS.map((r) => (
            <button key={r.kind} type="button" disabled={!canInteract} onClick={() => react(r.kind)} aria-pressed={mine.includes(r.kind)}
              className={cn("inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm transition", mine.includes(r.kind) ? "bg-lavender-soft font-semibold text-lavender-dark" : "hover:bg-cream")}
              title={t[r.key]} aria-label={`${t[r.key]} (${counts[r.kind]})`}>
              <span aria-hidden>{r.emoji}</span>{counts[r.kind] > 0 && <span>{counts[r.kind]}</span>}
            </button>
          ))}
          <Link href={`/community/post/${post.id}#comments`} className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm text-muted hover:bg-cream">
            <MessageCircle className="h-4 w-4" />{post.commentCount}<span className="sr-only">{post.type === "question" ? t.replies : t.comments}</span>
          </Link>
          <button type="button" onClick={save} aria-pressed={saved} className={cn("ml-auto inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm", saved ? "text-lavender-dark" : "text-muted hover:bg-cream")}>
            <Bookmark className={cn("h-4 w-4", saved && "fill-current")} />{saved ? t.unsave : t.save}
          </button>
        </footer>
      )}
      <ReportDialog open={reporting} onClose={() => setReporting(false)} lang={lang} target={{ postId: post.id }} />
    </article>
  );
}
