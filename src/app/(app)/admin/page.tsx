import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { formatDateTime, humanize } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/ui/server";
import { Alert, Badge } from "@/components/ui";
import { cn } from "@/lib/utils";
import { UserRow, ContentManager, ActivityManager, type ContentRow, type ActivityRow } from "./AdminClient";
import { DismissReportButton, JoinRequestButtons, ModerationQueue, RevokeButton, UnsuspendButton, VerificationQueue, type QueueItem, type VerificationItem } from "./CommunityAdmin";

export const metadata = { title: "Admin" };

const TABS = [
  { value: "overview", label: "Overview", admin: false },
  { value: "content", label: "Content & reviews", admin: false },
  { value: "activities", label: "Activity library", admin: false },
  { value: "community", label: "Parent Circle", admin: false },
  { value: "users", label: "Users & plans", admin: true },
  { value: "audit", label: "Audit log", admin: true },
  { value: "errors", label: "Errors", admin: true },
];

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const { tab: rawTab = "overview", q = "" } = await searchParams;
  const { supabase, appUser } = await getSession();
  const isAdmin = appUser.app_role === "admin";
  if (!isAdmin && appUser.app_role !== "reviewer") notFound();
  const tabs = TABS.filter((t) => isAdmin || !t.admin);
  const tab = tabs.some((t) => t.value === rawTab) ? rawTab : "overview";
  await supabase.rpc("log_event", { p_action: "admin.view", p_child: null, p_details: { tab } });

  let body: React.ReactNode = null;
  if (tab === "overview") {
    const { data: stats, error } = await supabase.rpc("admin_stats");
    const st = (stats ?? {}) as Record<string, number | Record<string, number>>;
    body = error ? <Alert tone="danger">{error.message}</Alert> : (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Users" value={String(st.users ?? 0)} hint={`${st.users_last_30d ?? 0} new in 30 days`} />
          <StatCard label="Children (excl. demo)" value={String(st.children ?? 0)} />
          <StatCard label="Paid-tier users" value={String(st.premium_users ?? 0)} />
          <StatCard label="Records, last 7 days" value={String(st.records_last_7d ?? 0)} />
          <StatCard label="AI conversations" value={String(st.ai_conversations ?? 0)} />
          <StatCard label="Errors, last 7 days" value={String(st.errors_last_7d ?? 0)} />
          <StatCard label="Content awaiting review" value={String(st.content_pending_review ?? 0)} />
          <StatCard label="Activities awaiting review" value={String(st.activities_pending_review ?? 0)} />
        </div>
        <div className="card"><h2 className="h2 mb-2">Users by plan</h2>
          <div className="flex flex-wrap gap-2">{Object.entries((st.tiers ?? {}) as Record<string, number>).map(([k, v]) => <Badge key={k} tone="lavender">{humanize(k)}: {v}</Badge>)}</div>
        </div>
        <p className="text-xs text-muted">Counts come directly from the database. Admin views are recorded in the audit log.</p>
      </div>
    );
  } else if (tab === "users") {
    let query = supabase.from("users").select("id,email,app_role,subscription_tier,disabled,ai_messages_used,created_at").order("created_at", { ascending: false }).limit(200);
    if (q) query = query.ilike("email", `%${q.replace(/[%_]/g, "")}%`);
    const { data } = await query;
    body = (
      <div className="space-y-3">
        <form className="flex gap-2"><input type="hidden" name="tab" value="users" /><input name="q" defaultValue={q} className="input" placeholder="Search by email" /><button className="btn-soft">Search</button></form>
        <p className="text-xs text-muted">Plan changes are manual — no payments are collected in this version.</p>
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[760px] text-sm">
            <thead><tr className="border-b border-[#eee8f7] text-left text-xs text-muted"><th className="p-3">Email</th><th className="p-3">Role</th><th className="p-3">Plan</th><th className="p-3">Disabled</th><th className="p-3">AI used</th><th className="p-3">Joined</th><th className="p-3" /></tr></thead>
            <tbody>{(data ?? []).map((u) => <UserRow key={u.id} user={u} self={u.id === appUser.id} />)}</tbody>
          </table>
        </div>
      </div>
    );
  } else if (tab === "content") {
    const [{ data: items }, { data: reviews }] = await Promise.all([
      supabase.from("educational_content").select("id,slug,content_type,category,title,summary,body,sections,sources,author,status,review_status,reviewer_name,reviewer_credentials,last_reviewed,version,language,updated_at").order("updated_at", { ascending: false }),
      supabase.from("content_reviews").select("id,content_id,activity_id,reviewer_name,reviewer_credentials,decision,comments,content_version,created_at").order("created_at", { ascending: false }).limit(300),
    ]);
    body = <ContentManager items={(items ?? []) as ContentRow[]} reviews={reviews ?? []} isAdmin={isAdmin} />;
  } else if (tab === "activities") {
    const [{ data: items }, { data: reviews }] = await Promise.all([
      supabase.from("activity_library").select("*").is("owner_id", null).order("library").order("title"),
      supabase.from("content_reviews").select("id,content_id,activity_id,reviewer_name,reviewer_credentials,decision,comments,content_version,created_at").not("activity_id", "is", null).order("created_at", { ascending: false }).limit(300),
    ]);
    body = <ActivityManager items={(items ?? []) as ActivityRow[]} reviews={reviews ?? []} isAdmin={isAdmin} />;
  } else if (tab === "community") {
    const [{ data: reports }, { data: heldPosts }, { data: heldComments }, verifs, { data: pros }, { data: suspended }, { data: joins }, { data: log }] = await Promise.all([
      supabase.from("community_reports").select("id,post_id,comment_id,reported_user_id,reason,details,priority,created_at").eq("status", "open").order("created_at").limit(300),
      supabase.from("community_posts").select("id").eq("status", "pending_review").limit(200),
      supabase.from("community_comments").select("id").eq("status", "pending_review").limit(200),
      isAdmin ? supabase.from("professional_verifications").select("id,user_id,profession,full_name,license_type,license_number,issuing_body,document_path,created_at,professional_profiles(bio)").eq("status", "pending").order("created_at")
        : Promise.resolve({ data: [] as never[] }),
      isAdmin ? supabase.from("professional_profiles").select("user_id,profession,verified_at").eq("status", "verified") : Promise.resolve({ data: [] as never[] }),
      supabase.from("community_members").select("user_id,display_name,suspended_until").eq("status", "suspended"),
      supabase.from("community_group_members").select("id,user_id,created_at,community_groups(name_en)").eq("status", "pending"),
      supabase.from("community_moderation_actions").select("id,moderator_id,action,target_user_id,reason,created_at").order("created_at", { ascending: false }).limit(50),
    ]);
    const postIds = new Set<string>((heldPosts ?? []).map((p) => p.id));
    const commentIds = new Set<string>((heldComments ?? []).map((c) => c.id));
    for (const r of reports ?? []) { if (r.comment_id) commentIds.add(r.comment_id); else if (r.post_id) postIds.add(r.post_id); }
    const [{ data: posts }, { data: comments }] = await Promise.all([
      postIds.size ? supabase.from("community_posts").select("id,title,body,status,author_id,created_at").in("id", [...postIds]) : Promise.resolve({ data: [] as { id: string; title: string | null; body: string; status: string; author_id: string; created_at: string }[] }),
      commentIds.size ? supabase.from("community_comments").select("id,post_id,body,status,author_id,created_at").in("id", [...commentIds]) : Promise.resolve({ data: [] as { id: string; post_id: string; body: string; status: string; author_id: string; created_at: string }[] }),
    ]);
    const verifRows = (verifs.data ?? []) as { id: string; user_id: string; profession: string; full_name: string; license_type: string; license_number: string; issuing_body: string; document_path: string | null; created_at: string; professional_profiles: { bio: string | null } | { bio: string | null }[] | null }[];
    const userIds = new Set<string>([
      ...(posts ?? []).map((p) => p.author_id), ...(comments ?? []).map((c) => c.author_id),
      ...verifRows.map((v) => v.user_id), ...((pros ?? []) as { user_id: string }[]).map((p) => p.user_id),
      ...(joins ?? []).map((j) => j.user_id), ...(reports ?? []).map((r) => r.reported_user_id).filter((x): x is string => !!x),
      ...(log ?? []).flatMap((l) => [l.moderator_id, l.target_user_id]).filter((x): x is string => !!x),
    ]);
    const { data: members } = userIds.size ? await supabase.from("community_members").select("user_id,display_name").in("user_id", [...userIds]) : { data: [] };
    const { data: staffUsers } = userIds.size ? await supabase.from("users").select("id,email").in("id", [...userIds]) : { data: [] };
    const nameOf = (id?: string | null) => (id && ((members ?? []).find((m) => m.user_id === id)?.display_name ?? (staffUsers ?? []).find((u) => u.id === id)?.email)) || "—";
    const queue = new Map<string, QueueItem>();
    const ensure = (target: "post" | "comment", id: string): QueueItem | null => {
      const key = `${target}:${id}`;
      if (queue.has(key)) return queue.get(key)!;
      const row = target === "post" ? (posts ?? []).find((p) => p.id === id) : (comments ?? []).find((c) => c.id === id);
      if (!row) return null;
      const item: QueueItem = { key, target, id, postId: target === "post" ? id : (row as { post_id: string }).post_id, title: target === "post" ? (row as { title: string | null }).title : null,
        body: row.body, status: row.status, authorId: row.author_id, authorName: nameOf(row.author_id), urgent: false, reasons: [], details: [], reportIds: [], reportCount: 0, createdAt: row.created_at };
      queue.set(key, item);
      return item;
    };
    for (const r of reports ?? []) {
      const it = r.comment_id ? ensure("comment", r.comment_id) : r.post_id ? ensure("post", r.post_id) : null;
      if (!it) continue;
      it.reportIds.push(r.id); it.reportCount += r.reason === "auto_flag" ? 0 : 1;
      const reason = r.reason === "auto_flag" ? `auto: ${r.details}` : r.reason;
      if (!it.reasons.includes(reason)) it.reasons.push(reason);
      if (r.details && r.reason !== "auto_flag") it.details.push(r.details);
      if (r.priority === "urgent") it.urgent = true;
    }
    for (const p of heldPosts ?? []) ensure("post", p.id);
    for (const c of heldComments ?? []) ensure("comment", c.id);
    const items = [...queue.values()].sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.createdAt.localeCompare(b.createdAt));
    const userReports = (reports ?? []).filter((r) => !r.post_id && !r.comment_id);
    const verifications: VerificationItem[] = verifRows.map((v) => ({ ...v, userId: v.user_id, displayName: nameOf(v.user_id), bio: (Array.isArray(v.professional_profiles) ? v.professional_profiles[0] : v.professional_profiles)?.bio ?? null }));

    body = (
      <div className="space-y-6">
        <p className="text-sm text-muted">Urgent items (child safety, self-harm, dangerous treatments) are listed first. Every decision is recorded in the moderation log below. Moderators never see members&apos; child records.</p>
        <section><h2 className="h2 mb-2">Review queue ({items.length})</h2><ModerationQueue items={items} /></section>
        {userReports.length > 0 && (
          <section><h2 className="h2 mb-2">Reports about members</h2>
            <ul className="space-y-2">{userReports.map((r) => <li key={r.id} className="card flex items-center justify-between gap-2 p-3 text-sm"><span><b>{nameOf(r.reported_user_id)}</b> · {r.reason.replace(/_/g, " ")}{r.details ? ` — ${r.details}` : ""}</span><DismissReportButton id={r.id} /></li>)}</ul>
          </section>
        )}
        {isAdmin && <section><h2 className="h2 mb-2">Professional verification ({verifications.length})</h2><VerificationQueue items={verifications} selfId={appUser.id} /></section>}
        {isAdmin && (pros ?? []).length > 0 && (
          <section><h2 className="h2 mb-2">Verified professionals</h2>
            <ul className="card divide-y divide-[#f3eef9] p-0">{((pros ?? []) as { user_id: string; profession: string; verified_at: string | null }[]).map((p) => <li key={p.user_id} className="flex items-center justify-between p-3 text-sm"><span>{nameOf(p.user_id)} · {p.profession.replace(/_/g, " ")} · {formatDateTime(p.verified_at)}</span><RevokeButton userId={p.user_id} /></li>)}</ul>
          </section>
        )}
        <section><h2 className="h2 mb-2">Paused members</h2>
          {(suspended ?? []).length === 0 ? <p className="text-sm text-muted">None.</p> : <ul className="card divide-y divide-[#f3eef9] p-0">{suspended!.map((m) => <li key={m.user_id} className="flex items-center justify-between p-3 text-sm"><span>{m.display_name} · until {formatDateTime(m.suspended_until)}</span><UnsuspendButton userId={m.user_id} /></li>)}</ul>}
        </section>
        {(joins ?? []).length > 0 && (
          <section><h2 className="h2 mb-2">Group join requests</h2>
            <ul className="card divide-y divide-[#f3eef9] p-0">{joins!.map((j) => { const g = (Array.isArray(j.community_groups) ? j.community_groups[0] : j.community_groups) as { name_en: string } | null; return <li key={j.id} className="flex items-center justify-between p-3 text-sm"><span>{nameOf(j.user_id)} → {g?.name_en}</span><JoinRequestButtons id={j.id} /></li>; })}</ul>
          </section>
        )}
        <section><h2 className="h2 mb-2">Moderation log</h2>
          {(log ?? []).length === 0 ? <p className="text-sm text-muted">No actions yet.</p> : (
            <div className="card overflow-x-auto p-0"><table className="w-full min-w-[640px] text-sm"><thead><tr className="border-b border-[#eee8f7] text-left text-xs text-muted"><th className="p-3">When</th><th className="p-3">Moderator</th><th className="p-3">Action</th><th className="p-3">Member</th><th className="p-3">Reason</th></tr></thead>
              <tbody>{log!.map((l) => <tr key={l.id} className="border-b border-[#f6f3fa]"><td className="whitespace-nowrap p-3">{formatDateTime(l.created_at)}</td><td className="p-3">{nameOf(l.moderator_id)}</td><td className="p-3">{l.action.replace(/_/g, " ")}</td><td className="p-3">{nameOf(l.target_user_id)}</td><td className="p-3">{l.reason}</td></tr>)}</tbody></table></div>
          )}
        </section>
      </div>
    );
  } else if (tab === "audit") {
    const { data } = await supabase.from("audit_logs").select("id,actor_id,action,table_name,record_id,child_id,details,created_at").order("created_at", { ascending: false }).limit(200);
    const actorIds = [...new Set((data ?? []).map((r) => r.actor_id).filter(Boolean))];
    const { data: actors } = actorIds.length ? await supabase.from("users").select("id,email").in("id", actorIds) : { data: [] };
    const email = new Map((actors ?? []).map((a) => [a.id, a.email]));
    body = (
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-sm">
          <thead><tr className="border-b border-[#eee8f7] text-left text-xs text-muted"><th className="p-3">When</th><th className="p-3">Actor</th><th className="p-3">Action</th><th className="p-3">Table</th><th className="p-3">Details</th></tr></thead>
          <tbody>{(data ?? []).map((r) => (
            <tr key={r.id} className="border-b border-[#f6f3fa] align-top"><td className="p-3 whitespace-nowrap">{formatDateTime(r.created_at)}</td><td className="p-3">{r.actor_id ? email.get(r.actor_id) ?? r.actor_id.slice(0, 8) : "system"}</td><td className="p-3">{r.action}</td><td className="p-3">{r.table_name ?? "—"}</td><td className="max-w-xs p-3 font-mono text-xs break-all">{r.details ? JSON.stringify(r.details) : ""}</td></tr>
          ))}</tbody>
        </table>
        <p className="p-3 text-xs text-muted">Most recent 200 entries. Audit entries cannot be edited or deleted from the app.</p>
      </div>
    );
  } else if (tab === "errors") {
    const { data } = await supabase.from("app_errors").select("id,message,path,digest,created_at").order("created_at", { ascending: false }).limit(200);
    body = !data?.length ? <p className="text-sm text-muted">No errors recorded. 🎉</p> : (
      <ul className="space-y-2">{data.map((e) => <li key={e.id} className="card p-3 text-sm"><div className="font-medium text-red-700">{e.message}</div><div className="text-xs text-muted">{formatDateTime(e.created_at)} · {e.path ?? "—"}{e.digest ? ` · digest ${e.digest}` : ""}</div></li>)}</ul>
    );
  }

  return (
    <div>
      <PageHeader title="Admin" emoji="🛡️" subtitle={isAdmin ? "Manage users, plans, content reviews and monitor the app." : "Review educational content and activities."} />
      <nav className="mb-4 flex gap-1 overflow-x-auto rounded-full bg-white p-1 shadow-[var(--shadow-soft)]" aria-label="Admin sections">
        {tabs.map((t) => <Link key={t.value} href={`/admin?tab=${t.value}`} className={cn("whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium", tab === t.value ? "bg-lavender text-white" : "text-ink hover:bg-lavender-soft")}>{t.label}</Link>)}
      </nav>
      {body}
    </div>
  );
}
