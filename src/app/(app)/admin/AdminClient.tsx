"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardCheck, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, ConfirmButton, EmptyState, Modal, useToast } from "@/components/ui";
import { deleteContent, deleteGlobalActivity, saveContent, saveGlobalActivity, setUser, submitReview, type ActivityInput, type ContentInput } from "@/lib/actions/admin";
import { adminDeleteUser, adminInviteUser } from "@/lib/actions/platform";
import { formatDate, formatDateTime, humanize } from "@/lib/utils";
import { ROLE_LABEL } from "@/lib/roles";

type Review = { id: string; content_id: string | null; activity_id: string | null; reviewer_name: string; reviewer_credentials: string | null; decision: string; comments: string | null; content_version: number | null; created_at: string };
export type ContentRow = ContentInput & { id: string; review_status: string; reviewer_name: string | null; reviewer_credentials: string | null; last_reviewed: string | null; version: number; updated_at: string };
export type ActivityRow = ActivityInput & { id: string; review_status: string; reviewed_by_name: string | null; reviewer_credentials: string | null; reviewed_at: string | null };

const reviewTone = (s: string) => (s === "approved" ? "sage" : s === "changes_requested" ? "red" : s === "in_review" ? "sky" : "gray") as "sage" | "red" | "sky" | "gray";

export function UserRow({ user, self, myRole }: { user: { id: string; email: string; app_role: string; subscription_tier: string; disabled: boolean; ai_messages_used: number; created_at: string }; self: boolean; myRole: string }) {
  // Managers cannot change admin or manager accounts (the database checks this too).
  const locked = self || (myRole !== "admin" && (user.app_role === "admin" || user.app_role === "manager"));
  const roleOptions = ["parent", "professional", "reviewer", "viewer", ...(myRole === "admin" || locked ? ["manager", "admin"] : [])];
  const toast = useToast();
  const router = useRouter();
  const [role, setRole] = useState(user.app_role);
  const [tier, setTier] = useState(user.subscription_tier);
  const [disabled, setDisabled] = useState(user.disabled);
  const [busy, setBusy] = useState(false);
  const dirty = role !== user.app_role || tier !== user.subscription_tier || disabled !== user.disabled;
  const save = async () => {
    setBusy(true);
    const r = await setUser({ id: user.id, role: role as "parent", tier: tier as "free", disabled });
    setBusy(false);
    if (r.ok) { toast("User updated"); router.refresh(); } else toast(r.error, "error");
  };
  const canDelete = !self && user.app_role !== "admin" && (user.app_role !== "manager" || myRole === "admin");
  // A card on phones, a row on wider screens.
  return (
    <li className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto_auto] sm:items-center sm:gap-4">
      <div className="min-w-0">
        <p className="flex min-w-0 items-center gap-1 font-semibold"><span className="truncate" title={user.email}>{user.email}</span>{self && <Badge tone="sky" className="shrink-0">You</Badge>}</p>
        <p className="text-xs text-muted">Joined {formatDate(user.created_at)} · AI used {user.ai_messages_used}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:contents">
        <label className="block min-w-0"><span className="mb-1 block text-xs text-muted sm:sr-only">Role</span>
          <select className="input min-h-10" value={role} onChange={(e) => setRole(e.target.value)} disabled={locked}>{[...new Set([...roleOptions, user.app_role])].map((r) => <option key={r} value={r}>{ROLE_LABEL[r] ?? humanize(r)}</option>)}</select></label>
        <label className="block min-w-0"><span className="mb-1 block text-xs text-muted sm:sr-only">Plan</span>
          <select className="input min-h-10" value={tier} onChange={(e) => setTier(e.target.value)} disabled={locked && !self}>{["free", "plus"].map((r) => <option key={r} value={r}>{humanize(r)}</option>)}</select></label>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-lavender" checked={disabled} disabled={locked} onChange={(e) => setDisabled(e.target.checked)} />Disabled</label>
      <div className="flex items-center gap-2">
        <button className="btn-soft min-h-10 flex-1 sm:flex-none" disabled={!dirty || busy} onClick={save}>Save</button>
        {canDelete && <DeleteUserButton id={user.id} email={user.email} role={user.app_role} />}
      </div>
    </li>
  );
}

/** Permanently deletes a parent or professional account after the admin types its email. */
function DeleteUserButton({ id, email, role }: { id: string; email: string; role: string }) {
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const pro = role === "professional";
  return (
    <>
      <button type="button" className="btn-ghost min-h-9 text-red-700" aria-label={`Delete ${email}`} onClick={() => { setTyped(""); setOpen(true); }}><Trash2 className="h-4 w-4" />Delete</button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title="Delete account permanently">
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true);
          const r = await adminDeleteUser(id, typed);
          setBusy(false);
          if (r.ok) { setOpen(false); toast("Account deleted"); router.refresh(); } else toast(r.error, "error");
        }}>
          <p className="text-sm">You are deleting <strong>{email}</strong> ({ROLE_LABEL[role] ?? humanize(role)}). This cannot be undone.</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {pro ? <>
              <li>Their listing is removed from Find a Specialist, with its credentials, photo and uploaded documents.</li>
              <li>Parents keep their own booking history; it no longer links to this professional.</li>
            </> : <>
              <li>Their child profiles, records, files, messages and bookings are deleted.</li>
              <li>Children shared with other caregivers are deleted too, if this parent owns them.</li>
            </>}
            <li>They can no longer log in. The deletion is recorded in the audit log.</li>
          </ul>
          <label className="block"><span className="label">Type the email to confirm</span>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" placeholder={email} /></label>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-danger" disabled={busy || typed.trim().toLowerCase() !== email.toLowerCase()}>{busy ? "Deleting…" : "Delete account"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

function ReviewForm({ target, id, onDone }: { target: "content" | "activity"; id: string; onDone: () => void }) {
  const toast = useToast();
  const [v, setV] = useState({ reviewer_name: "", reviewer_credentials: "", decision: "approved" as "approved" | "changes_requested" | "comment", comments: "", attest: false });
  const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      const r = await submitReview({ target, id, ...v, attest: v.attest as true });
      setBusy(false);
      if (r.ok) { toast("Review recorded"); onDone(); } else toast(r.error, "error");
    }}>
      <p className="text-sm text-muted">Record a review by a qualified professional. Their name and credentials will be shown to parents on approved content. Never enter a name without that person&apos;s actual review and consent.</p>
      <label className="block"><span className="label">Reviewer full name</span><input className="input" required value={v.reviewer_name} onChange={(e) => setV({ ...v, reviewer_name: e.target.value })} /></label>
      <label className="block"><span className="label">Professional credentials</span><input className="input" required placeholder="e.g. Licensed Speech-Language Pathologist, PRC #…" value={v.reviewer_credentials} onChange={(e) => setV({ ...v, reviewer_credentials: e.target.value })} /></label>
      <label className="block"><span className="label">Decision</span><select className="input" value={v.decision} onChange={(e) => setV({ ...v, decision: e.target.value as typeof v.decision })}><option value="approved">Approve</option><option value="changes_requested">Request changes</option><option value="comment">Comment only</option></select></label>
      <label className="block"><span className="label">Comments</span><textarea className="input min-h-24" value={v.comments} onChange={(e) => setV({ ...v, comments: e.target.value })} /></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 accent-lavender" checked={v.attest} onChange={(e) => setV({ ...v, attest: e.target.checked })} />I confirm this professional personally reviewed this version and agreed to be named.</label>
      <button className="btn-primary" disabled={busy || !v.attest}>{busy ? "Saving…" : "Save review"}</button>
    </form>
  );
}

function History({ reviews }: { reviews: Review[] }) {
  if (!reviews.length) return <p className="text-xs text-muted">No reviews yet.</p>;
  return (
    <ul className="space-y-1 text-xs">{reviews.map((r) => (
      <li key={r.id} className="rounded-lg bg-[#f7f5fb] p-2"><Badge tone={reviewTone(r.decision)}>{humanize(r.decision)}</Badge> <strong>{r.reviewer_name}</strong>{r.reviewer_credentials ? `, ${r.reviewer_credentials}` : ""} · {formatDateTime(r.created_at)}{r.content_version ? ` · v${r.content_version}` : ""}{r.comments && <p className="mt-1 whitespace-pre-wrap">{r.comments}</p>}</li>
    ))}</ul>
  );
}

const SECTIONS: [string, string][] = [["observe", "What parents may observe"], ["factors", "Possible contributing factors"], ["early_signs", "Early signs"], ["safety", "Immediate safety considerations"], ["try", "What parents can try"], ["avoid", "What to avoid"], ["communication", "Communication support"], ["recovery", "Recovery support"], ["seek_help", "When to seek professional help"]];

function ContentForm({ item, onDone }: { item?: ContentRow; onDone: () => void }) {
  const toast = useToast();
  const [v, setV] = useState<ContentInput>(item ? { slug: item.slug, content_type: item.content_type, category: item.category, title: item.title, summary: item.summary ?? "", body: item.body ?? "", sections: item.sections ?? {}, sources: item.sources ?? [], author: item.author ?? "", status: item.status, language: item.language }
    : { slug: "", content_type: "article", category: "", title: "", summary: "", body: "", sections: {}, sources: [], author: "", status: "draft", language: "en" });
  const [sourcesText, setSourcesText] = useState((v.sources ?? []).map((s) => `${s.title} | ${s.url} | ${s.publisher}`).join("\n"));
  const [busy, setBusy] = useState(false);
  const set = (k: keyof ContentInput, val: unknown) => setV((p) => ({ ...p, [k]: val }));
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const sources = sourcesText.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [title, url, publisher] = l.split("|").map((x) => x?.trim() ?? ""); return { title, url, publisher }; });
      setBusy(true);
      const r = await saveContent({ ...v, sources }, item?.id);
      setBusy(false);
      if (r.ok) { toast("Saved"); onDone(); } else toast(r.error, "error");
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="label">Title</span><input className="input" required value={v.title} onChange={(e) => set("title", e.target.value)} /></label>
        <label><span className="label">Slug</span><input className="input" required value={v.slug} onChange={(e) => set("slug", e.target.value.toLowerCase())} placeholder="e.g. toilet-training-tips" /></label>
        <label><span className="label">Type</span><select className="input" value={v.content_type} onChange={(e) => set("content_type", e.target.value)}><option value="article">Article</option><option value="calm_guide">CalmSteps guide</option></select></label>
        <label><span className="label">Category</span><input className="input" required value={v.category} onChange={(e) => set("category", e.target.value)} placeholder="e.g. sleep, speech, meltdowns" /></label>
        <label><span className="label">Status</span><select className="input" value={v.status} onChange={(e) => set("status", e.target.value)}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
        <label><span className="label">Language</span><select className="input" value={v.language} onChange={(e) => set("language", e.target.value)}><option value="en">English</option><option value="fil">Filipino</option></select></label>
        <label className="sm:col-span-2"><span className="label">Author</span><input className="input" value={v.author ?? ""} onChange={(e) => set("author", e.target.value)} /></label>
        <label className="sm:col-span-2"><span className="label">Summary</span><input className="input" value={v.summary ?? ""} onChange={(e) => set("summary", e.target.value)} /></label>
      </div>
      {v.content_type === "article" ? (
        <label className="block"><span className="label">Body (blank line between paragraphs)</span><textarea className="input min-h-56" value={v.body ?? ""} onChange={(e) => set("body", e.target.value)} /></label>
      ) : SECTIONS.map(([k, label]) => (
        <label key={k} className="block"><span className="label">{label}</span><textarea className="input min-h-20" value={(v.sections as Record<string, string> | null)?.[k] ?? ""} onChange={(e) => set("sections", { ...(v.sections ?? {}), [k]: e.target.value })} /></label>
      ))}
      <label className="block"><span className="label">Sources — one per line: Title | https://url | Publisher</span><textarea className="input min-h-24 font-mono text-xs" value={sourcesText} onChange={(e) => setSourcesText(e.target.value)} /></label>
      {item?.review_status === "approved" && <p className="text-xs text-amber-700">Changing the text of approved content creates a new version and returns it to “unreviewed”.</p>}
      <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}

export function ContentManager({ items, reviews, isAdmin }: { items: ContentRow[]; reviews: Review[]; isAdmin: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [editing, setEditing] = useState<ContentRow | "new" | null>(null);
  const [reviewing, setReviewing] = useState<ContentRow | null>(null);
  const [filter, setFilter] = useState("");
  const shown = items.filter((i) => !filter || i.review_status === filter);
  const done = () => { setEditing(null); setReviewing(null); router.refresh(); };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by review status"><option value="">All review states</option>{["unreviewed", "in_review", "changes_requested", "approved"].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</select>
        {isAdmin && <button className="btn-primary ml-auto" onClick={() => setEditing("new")}><Plus className="h-4 w-4" />New content</button>}
      </div>
      {!shown.length ? <EmptyState title="No content" /> : (
        <ul className="space-y-2">{shown.map((c) => (
          <li key={c.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap gap-1"><Badge tone={c.content_type === "calm_guide" ? "pink" : "sky"}>{c.content_type === "calm_guide" ? "CalmSteps guide" : "Article"}</Badge><Badge tone="cream">{humanize(c.status)}</Badge><Badge tone={reviewTone(c.review_status)}>{humanize(c.review_status)}</Badge><Badge tone="gray">v{c.version}</Badge></div>
                <div className="mt-1 font-semibold">{c.title}</div>
                <div className="text-xs text-muted">/{c.slug} · {humanize(c.category)} · updated {formatDateTime(c.updated_at)}{c.reviewer_name && c.review_status === "approved" ? ` · reviewed by ${c.reviewer_name}` : ""}</div>
              </div>
              <div className="flex gap-1">
                <button className="btn-soft min-h-9" onClick={() => setReviewing(c)}><ClipboardCheck className="h-4 w-4" />Review</button>
                <button className="btn-ghost min-h-9" onClick={() => setEditing(c)}><Pencil className="h-4 w-4" />Edit</button>
                {isAdmin && <ConfirmButton className="btn-danger min-h-9" onConfirm={async () => { const r = await deleteContent(c.id); if (r.ok) { toast("Deleted"); router.refresh(); } else toast(r.error, "error"); }}><Trash2 className="h-4 w-4" /></ConfirmButton>}
              </div>
            </div>
            <details className="mt-2"><summary className="cursor-pointer text-xs text-muted">Review history</summary><div className="mt-2"><History reviews={reviews.filter((r) => r.content_id === c.id)} /></div></details>
          </li>
        ))}</ul>
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "New content" : "Edit content"} wide>{editing && <ContentForm item={editing === "new" ? undefined : editing} onDone={done} />}</Modal>
      <Modal open={!!reviewing} onClose={() => setReviewing(null)} title={`Review: ${reviewing?.title ?? ""}`}>{reviewing && <ReviewForm target="content" id={reviewing.id} onDone={done} />}</Modal>
    </div>
  );
}

const EMPTY_ACTIVITY: ActivityInput = { library: "learning", category: "", title: "", description: "", objective: "", materials: "", instructions: "", duration_min: 10, age_reference: "", difficulty: "easy", adaptations: "", safety_notes: "", needs_professional_guidance: false, is_premium: false, published: false };

function ActivityForm({ item, onDone }: { item?: ActivityRow; onDone: () => void }) {
  const toast = useToast();
  const [v, setV] = useState<ActivityInput>(item ? { ...EMPTY_ACTIVITY, ...Object.fromEntries(Object.keys(EMPTY_ACTIVITY).map((k) => [k, (item as Record<string, unknown>)[k] ?? (EMPTY_ACTIVITY as Record<string, unknown>)[k]])) } as ActivityInput : EMPTY_ACTIVITY);
  const [busy, setBusy] = useState(false);
  const text = (k: keyof ActivityInput, label: string, area = false) => (
    <label className={area ? "sm:col-span-2" : ""}><span className="label">{label}</span>
      {area ? <textarea className="input min-h-20" value={String(v[k] ?? "")} onChange={(e) => setV({ ...v, [k]: e.target.value })} /> : <input className="input" value={String(v[k] ?? "")} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}
    </label>
  );
  const check = (k: "needs_professional_guidance" | "is_premium" | "published", label: string) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-lavender" checked={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.checked })} />{label}</label>
  );
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      const r = await saveGlobalActivity(v, item?.id);
      setBusy(false);
      if (r.ok) { toast("Saved"); onDone(); } else toast(r.error, "error");
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="label">Library</span><select className="input" value={v.library} onChange={(e) => setV({ ...v, library: e.target.value as "learning" })}><option value="learning">Learning</option><option value="sensory">Sensory</option></select></label>
        {text("category", "Category")}
        {text("title", "Title")}
        <label><span className="label">Difficulty</span><select className="input" value={v.difficulty ?? "easy"} onChange={(e) => setV({ ...v, difficulty: e.target.value as "easy" })}><option value="easy">Easy</option><option value="medium">Medium</option><option value="challenging">Challenging</option></select></label>
        <label><span className="label">Duration (min)</span><input type="number" min={1} max={240} className="input" value={v.duration_min ?? ""} onChange={(e) => setV({ ...v, duration_min: e.target.value ? Number(e.target.value) : null })} /></label>
        {text("age_reference", "Age reference")}
        {text("description", "Description", true)}
        {text("objective", "Objective", true)}
        {text("materials", "Materials", true)}
        {text("instructions", "Instructions", true)}
        {text("adaptations", "Adaptations", true)}
        {text("safety_notes", "Safety notes", true)}
      </div>
      <div className="flex flex-wrap gap-4">{check("needs_professional_guidance", "Needs professional guidance")}{check("is_premium", "Premium")}{check("published", "Published")}</div>
      <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}

export function ActivityManager({ items, reviews, isAdmin }: { items: ActivityRow[]; reviews: Review[]; isAdmin: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [editing, setEditing] = useState<ActivityRow | "new" | null>(null);
  const [reviewing, setReviewing] = useState<ActivityRow | null>(null);
  const done = () => { setEditing(null); setReviewing(null); router.refresh(); };
  return (
    <div className="space-y-3">
      {isAdmin && <div className="flex justify-end"><button className="btn-primary" onClick={() => setEditing("new")}><Plus className="h-4 w-4" />New activity</button></div>}
      {!items.length ? <EmptyState title="No global activities" /> : (
        <ul className="space-y-2">{items.map((a) => (
          <li key={a.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap gap-1"><Badge tone="sky">{humanize(a.library)}</Badge><Badge tone="cream">{a.published ? "Published" : "Hidden"}</Badge><Badge tone={reviewTone(a.review_status)}>{humanize(a.review_status)}</Badge>{a.is_premium && <Badge tone="amber">Premium</Badge>}{a.needs_professional_guidance && <Badge tone="pink">Professional guidance</Badge>}</div>
                <div className="mt-1 font-semibold">{a.title}</div>
                <div className="text-xs text-muted">{humanize(a.category)}{a.review_status === "approved" && a.reviewed_by_name ? <> · <CheckCircle2 className="inline h-3 w-3" /> {a.reviewed_by_name}</> : ""}</div>
              </div>
              <div className="flex gap-1">
                <button className="btn-soft min-h-9" onClick={() => setReviewing(a)}><ClipboardCheck className="h-4 w-4" />Review</button>
                <button className="btn-ghost min-h-9" onClick={() => setEditing(a)}><Pencil className="h-4 w-4" />Edit</button>
                {isAdmin && <ConfirmButton className="btn-danger min-h-9" onConfirm={async () => { const r = await deleteGlobalActivity(a.id); if (r.ok) { toast("Deleted"); router.refresh(); } else toast(r.error, "error"); }}><Trash2 className="h-4 w-4" /></ConfirmButton>}
              </div>
            </div>
            <details className="mt-2"><summary className="cursor-pointer text-xs text-muted">Review history</summary><div className="mt-2"><History reviews={reviews.filter((r) => r.activity_id === a.id)} /></div></details>
          </li>
        ))}</ul>
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "New activity" : "Edit activity"} wide>{editing && <ActivityForm item={editing === "new" ? undefined : editing} onDone={done} />}</Modal>
      <Modal open={!!reviewing} onClose={() => setReviewing(null)} title={`Review: ${reviewing?.title ?? ""}`}>{reviewing && <ReviewForm target="activity" id={reviewing.id} onDone={done} />}</Modal>
    </div>
  );
}

const ROLE_HELP: Record<string, string> = {
  parent: "Parent Portal: child profiles, tracker, activities, AI Assistant, Parent Circle. Free plan to start.",
  professional: "Professional Portal: they complete their profile and upload credentials. Not shown to parents until you approve them.",
  viewer: "Staff · View only: can look at every admin page (users, professionals, reports, analytics) but cannot change anything.",
  reviewer: "Staff · Editor: edits and reviews articles and activities, and moderates Parent Circle. No access to user accounts or billing.",
  manager: "Staff · Manager: can do everything an admin does (users, verification, subscriptions, support), except manage admin and manager accounts.",
  admin: "Full access to everything, including adding and removing managers and admins.",
};

/** Adds a user with a role. They get an email invitation and choose their own password. */
export function AddUserButton({ myRole }: { myRole: string }) {
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ name: "", email: "", role: "parent" as "parent" | "professional" | "reviewer" | "viewer" | "manager" | "admin" });
  const [confirmAdmin, setConfirmAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  return (
    <>
      <button type="button" className="btn-primary" onClick={() => { setV({ name: "", email: "", role: "parent" }); setConfirmAdmin(false); setError(null); setLink(null); setOpen(true); }}><Plus className="h-4 w-4" />Add user</button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title="Add a user">
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setError(null);
          const r = await adminInviteUser(v);
          setBusy(false);
          if (!r.ok) return setError(r.error);
          router.refresh();
          if (r.data?.link) setLink(r.data.link);
          else { setOpen(false); toast(`Invitation sent to ${v.email}`); }
        }}>
          {link ? (
            <div className="space-y-3">
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">The account for <strong className="break-all">{v.email}</strong> is ready, but the invitation email could not be sent. Copy this one-time link and send it to them yourself (for example by Messenger or Viber). It lets them set their password, so send it only to that person.</p>
              <input readOnly className="input text-xs" value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invitation link" />
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Done</button>
                <button type="button" className="btn-primary" onClick={async () => { try { await navigator.clipboard.writeText(link); toast("Link copied"); } catch { toast("Select the link and copy it", "error"); } }}>Copy link</button>
              </div>
            </div>
          ) : <>
          <label className="block"><span className="label">Full name</span><input className="input" required minLength={2} maxLength={80} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
          <label className="block"><span className="label">Email</span><input className="input" type="email" required value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} autoComplete="off" /></label>
          <label className="block"><span className="label">Role</span>
            <select className="input" value={v.role} onChange={(e) => { setV({ ...v, role: e.target.value as typeof v.role }); setConfirmAdmin(false); }}>
              <optgroup label="Users"><option value="parent">Parent</option><option value="professional">Professional</option></optgroup>
              <optgroup label="Staff (Admin Portal)">
                <option value="viewer">Viewer (view only)</option><option value="reviewer">Editor (content &amp; community)</option>
                {myRole === "admin" && <><option value="manager">Manager</option><option value="admin">Admin</option></>}
              </optgroup>
            </select>
            <span className="mt-1 block text-xs text-muted">{ROLE_HELP[v.role]}</span></label>
          {(v.role === "admin" || v.role === "manager") && (
            <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><input type="checkbox" className="mt-0.5 h-5 w-5 accent-lavender" checked={confirmAdmin} onChange={(e) => setConfirmAdmin(e.target.checked)} />
              I trust this person with {v.role === "admin" ? "full admin" : "manager"} access to all families&apos; and professionals&apos; data.</label>
          )}
          <p className="text-xs text-muted">We email them an invitation link. They choose their own password; you never see it. The link works once.</p>
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-primary" disabled={busy || ((v.role === "admin" || v.role === "manager") && !confirmAdmin)}>{busy ? "Sending…" : "Send invitation"}</button>
          </div>
          </>}
        </form>
      </Modal>
    </>
  );
}
