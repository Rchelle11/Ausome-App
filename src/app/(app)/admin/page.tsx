import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { formatDateTime, humanize } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/ui/server";
import { Alert, Badge } from "@/components/ui";
import { cn } from "@/lib/utils";
import { UserRow, ContentManager, ActivityManager, type ContentRow, type ActivityRow } from "./AdminClient";

export const metadata = { title: "Admin" };

const TABS = [
  { value: "overview", label: "Overview", admin: false },
  { value: "content", label: "Content & reviews", admin: false },
  { value: "activities", label: "Activity library", admin: false },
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
