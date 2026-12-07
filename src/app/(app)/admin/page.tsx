import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { formatDateTime, humanize } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/ui/server";
import { Alert, Badge } from "@/components/ui";
import { cn } from "@/lib/utils";
import { UserRow, AddUserButton, ContentManager, ActivityManager, type ContentRow, type ActivityRow } from "./AdminClient";
import { CredentialReview, DetailVerify, ExpiryCheckButton, GuideReviewForm, ListingReview, OpenCredentialDoc } from "./SpecialistAdmin";
import { CREDENTIAL_TYPES, feeRange, PAYMENTS, regionName, SERVICES, VERIFY_STATUS, WEEKDAYS } from "@/lib/specialists/text";
import { MessageReports } from "./MessageReports";
import { FoundingToggle, RecruitmentCRM, SupportAdmin, type ProspectActivity, type ProspectRow, type SupportRow } from "./PlatformAdmin";
import { peso } from "@/lib/plans";
import { DismissReportButton, JoinRequestButtons, ModerationQueue, RevokeButton, UnsuspendButton, VerificationQueue, type QueueItem, type VerificationItem } from "./CommunityAdmin";

export const metadata = { title: "Admin" };

const TABS = [
  { value: "overview", label: "Overview", admin: false },
  { value: "support", label: "Support", admin: true },
  { value: "recruitment", label: "Recruitment", admin: true },
  { value: "billing", label: "Billing", admin: true },
  { value: "content", label: "Content & reviews", admin: false },
  { value: "activities", label: "Activity library", admin: false },
  { value: "community", label: "Parent Circle", admin: false },
  { value: "specialists", label: "Specialists", admin: true },
  { value: "messages", label: "Reported messages", admin: true },
  { value: "guide", label: "Development guide", admin: false },
  { value: "users", label: "Users & plans", admin: true },
  { value: "audit", label: "Audit log", admin: true },
  { value: "errors", label: "Errors", admin: true },
];

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; role?: string }> }) {
  const sp = await searchParams;
  const { tab: rawTab = "overview", q = "" } = sp;
  const { supabase, appUser } = await getSession();
  const myRole = appUser.app_role;
  // Admins, managers and viewers see every tab; editors (reviewer) see content and community.
  const isAdmin = myRole === "admin" || myRole === "manager" || myRole === "viewer";
  const viewOnly = myRole === "viewer";
  if (!isAdmin && myRole !== "reviewer") notFound();
  const tabs = TABS.filter((t) => isAdmin || !t.admin);
  const tab = tabs.some((t) => t.value === rawTab) ? rawTab : "overview";
  await supabase.rpc("log_event", { p_action: "admin.view", p_child: null, p_details: { tab } });

  let body: React.ReactNode = null;
  if (tab === "overview") {
    const [{ data: stats, error }, platform] = await Promise.all([
      supabase.rpc("admin_stats", undefined, { get: viewOnly }),
      isAdmin ? supabase.rpc("admin_platform_stats", undefined, { get: viewOnly }) : Promise.resolve({ data: null, error: null }),
    ]);
    const st = (stats ?? {}) as Record<string, number | Record<string, number>>;
    const ps = (platform.data ?? null) as (Record<string, number> & { recruitment: Record<string, number> }) | null;
    body = error ? <Alert tone="danger">{error.message}</Alert> : (
      <div className="space-y-4">
        {ps && (
          <>
            <h2 className="h2">Platform</h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="Monthly recurring revenue" value={peso(ps.mrr_centavos ?? 0)} hint="Active Plus, not cancelling; yearly ÷ 12" />
              <StatCard label="Paid in last 30 days" value={peso(ps.revenue_30d_centavos ?? 0)} />
              <StatCard label="Active Plus subscriptions" value={String(ps.active_subscriptions ?? 0)} hint={`${ps.plus_users ?? 0} accounts on Plus`} />
              <StatCard label="Parents" value={String(ps.parents ?? 0)} hint={`${ps.parents_30d ?? 0} new in 30 days`} />
              <StatCard label="Children (excl. demo)" value={String(ps.children ?? 0)} />
              <StatCard label="Listed professionals" value={String(ps.professionals_listed ?? 0)} hint={`${ps.founding_professionals ?? 0} founding`} />
              <StatCard label="Pending verifications" value={String(ps.pending_verifications ?? 0)} />
              <StatCard label="Bookings, last 30 days" value={String(ps.bookings_30d ?? 0)} hint={`${ps.bookings_upcoming ?? 0} upcoming · ${ps.bookings_pending ?? 0} awaiting reply`} />
              <StatCard label="Messages, last 7 days" value={String(ps.messages_7d ?? 0)} />
              <StatCard label="Parent Circle members" value={String(ps.community_members ?? 0)} hint={`${ps.posts_7d ?? 0} posts · ${ps.comments_7d ?? 0} comments this week`} />
              <StatCard label="Open reports" value={String(ps.open_reports ?? 0)} />
              <StatCard label="Open support requests" value={String(ps.open_support ?? 0)} />
            </div>
            {Object.keys(ps.recruitment ?? {}).length > 0 && (
              <div className="card"><h2 className="h2 mb-2">Recruitment pipeline</h2>
                <div className="flex flex-wrap gap-2">{Object.entries(ps.recruitment).map(([k, v]) => <Badge key={k} tone="lavender">{humanize(k)}: {v}</Badge>)}</div>
              </div>
            )}
            <h2 className="h2 pt-2">Records and content</h2>
          </>
        )}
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
    const roleFilter = ["parent", "professional", "staff"].includes(sp.role ?? "") ? sp.role! : "";
    if (roleFilter === "staff") query = query.in("app_role", ["admin", "manager", "reviewer", "viewer"]);
    else if (roleFilter) query = query.eq("app_role", roleFilter);
    const { data } = await query;
    body = (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="h2">Users</h2>{!viewOnly && <AddUserButton myRole={myRole} />}</div>
        <form className="flex gap-2"><input type="hidden" name="tab" value="users" />{roleFilter && <input type="hidden" name="role" value={roleFilter} />}<input name="q" defaultValue={q} className="input" placeholder="Search by email" /><button className="btn-soft">Search</button></form>
        <nav className="flex flex-wrap gap-2" aria-label="Filter by account type">
          {[["", "All"], ["parent", "Parents"], ["professional", "Professionals"], ["staff", "Staff"]].map(([k, label]) => (
            <Link key={k} href={`/admin?tab=users${k ? `&role=${k}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={`rounded-full px-3 py-1 text-sm ${roleFilter === k ? "bg-lavender-strong text-white" : "bg-white text-ink ring-1 ring-line hover:bg-lavender-soft"}`}>{label}</Link>
          ))}
        </nav>
        <p className="text-xs text-muted">Changing a plan here is a manual override; it does not charge or refund anyone.</p>
        <div className="card p-0">
          <div className="hidden border-b border-line px-4 py-2 text-xs text-muted sm:grid sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto_auto] sm:gap-4" aria-hidden>
            <span>User</span><span>Role</span><span>Plan</span><span>Access</span><span className="w-32" />
          </div>
          <ul className="divide-y divide-line">{(data ?? []).map((u) => <UserRow key={u.id} user={u} self={u.id === appUser.id} myRole={myRole} />)}</ul>
          {(data ?? []).length === 0 && <p className="p-6 text-center text-sm text-muted">No users match.</p>}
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
            <ul className="card divide-y divide-line p-0">{((pros ?? []) as { user_id: string; profession: string; verified_at: string | null }[]).map((p) => <li key={p.user_id} className="flex items-center justify-between p-3 text-sm"><span>{nameOf(p.user_id)} · {p.profession.replace(/_/g, " ")} · {formatDateTime(p.verified_at)}</span><RevokeButton userId={p.user_id} /></li>)}</ul>
          </section>
        )}
        <section><h2 className="h2 mb-2">Paused members</h2>
          {(suspended ?? []).length === 0 ? <p className="text-sm text-muted">None.</p> : <ul className="card divide-y divide-line p-0">{suspended!.map((m) => <li key={m.user_id} className="flex items-center justify-between p-3 text-sm"><span>{m.display_name} · until {formatDateTime(m.suspended_until)}</span><UnsuspendButton userId={m.user_id} /></li>)}</ul>}
        </section>
        {(joins ?? []).length > 0 && (
          <section><h2 className="h2 mb-2">Group join requests</h2>
            <ul className="card divide-y divide-line p-0">{joins!.map((j) => { const g = (Array.isArray(j.community_groups) ? j.community_groups[0] : j.community_groups) as { name_en: string } | null; return <li key={j.id} className="flex items-center justify-between p-3 text-sm"><span>{nameOf(j.user_id)} → {g?.name_en}</span><JoinRequestButtons id={j.id} /></li>; })}</ul>
          </section>
        )}
        <section><h2 className="h2 mb-2">Moderation log</h2>
          {(log ?? []).length === 0 ? <p className="text-sm text-muted">No actions yet.</p> : (
            <div className="card overflow-x-auto p-0"><table className="w-full min-w-[640px] text-sm"><thead><tr className="border-b border-line text-left text-xs text-muted"><th className="p-3">When</th><th className="p-3">Moderator</th><th className="p-3">Action</th><th className="p-3">Member</th><th className="p-3">Reason</th></tr></thead>
              <tbody>{log!.map((l) => <tr key={l.id} className="border-b border-line/60"><td className="whitespace-nowrap p-3">{formatDateTime(l.created_at)}</td><td className="p-3">{nameOf(l.moderator_id)}</td><td className="p-3">{l.action.replace(/_/g, " ")}</td><td className="p-3">{nameOf(l.target_user_id)}</td><td className="p-3">{l.reason}</td></tr>)}</tbody></table></div>
          )}
        </section>
      </div>
    );
  } else if (tab === "specialists") {
    const soon = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
    const [{ data: queue }, { data: expiring }, { data: listed }] = await Promise.all([
      supabase.from("specialists").select(
        "id,full_name,credentials_suffix,status,status_note,user_id,is_seed,created_at,updated_at,fee_min,fee_max,fees_verified_at,payment_options,payment_verified_at,contact_phone,contact_email,website," +
        "category:specialist_categories(name_en,credential_hint)," +
        "credentials:specialist_credentials(id,credential_type,title,issuing_body,credential_number,issued_on,expires_on,document_path,is_primary,status,review_notes)," +
        "clinics:specialist_clinics(id,name,phone,verified_at,locations:clinic_locations(address_line,city,region))," +
        "services:specialist_services(id,service,fee_min,fee_max,fee_verified_at)," +
        "hours:specialist_availability(id,weekday,start_time,end_time,verified_at)")
        .in("status", ["pending", "under_review", "needs_info", "verified", "expired"]).order("updated_at").limit(100),
      supabase.from("specialist_credentials").select("id,title,expires_on,status,specialist:specialists(full_name)").eq("status", "verified").not("expires_on", "is", null).lte("expires_on", soon).order("expires_on"),
      supabase.from("specialists").select("id", { count: "exact", head: true }).eq("status", "verified"),
    ]);
    const { data: founderRows } = await supabase.from("specialists").select("id,full_name,founding_professional,founding_since").eq("status", "verified").eq("is_seed", false).order("full_name").limit(300);
    const founders = (founderRows ?? []) as { id: string; full_name: string; founding_professional: boolean; founding_since: string | null }[];
    type Q = {
      id: string; full_name: string; credentials_suffix: string | null; status: string; status_note: string | null; user_id: string | null; is_seed: boolean; created_at: string; updated_at: string;
      fee_min: number | null; fee_max: number | null; fees_verified_at: string | null; payment_options: string[]; payment_verified_at: string | null;
      contact_phone: string | null; contact_email: string | null; website: string | null;
      category: { name_en: string; credential_hint: string } | null;
      credentials: { id: string; credential_type: string; title: string; issuing_body: string; credential_number: string | null; issued_on: string | null; expires_on: string | null; document_path: string | null; is_primary: boolean; status: string; review_notes: string | null }[];
      clinics: { id: string; name: string; phone: string | null; verified_at: string | null; locations: { address_line: string; city: string; region: string }[] }[];
      services: { id: string; service: string; fee_min: number | null; fee_max: number | null; fee_verified_at: string | null }[];
      hours: { id: string; weekday: number; start_time: string; end_time: string; verified_at: string | null }[];
    };
    const rows = (queue ?? []) as unknown as Q[];
    const pending = rows.filter((r) => r.status !== "verified" || r.credentials.some((c) => ["pending", "under_review"].includes(c.status))
      || r.clinics.some((c) => !c.verified_at) || r.services.some((v) => v.fee_min != null && !v.fee_verified_at) || r.hours.some((h) => !h.verified_at)
      || ((r.fee_min != null || r.fee_max != null) && !r.fees_verified_at) || (r.payment_options.length > 0 && !r.payment_verified_at));
    body = (
      <div className="space-y-6">
        <Alert tone="info" title="How verification works">
          Check each credential against its issuing body (for PRC licences, the PRC online verification service) and write how you checked it. A listing becomes visible only when its primary credential is verified and unexpired. A verified licence is not the same as verified autism training — verify autism-related training as its own credential. Fees, payment options, clinics and hours are shown to parents only after you verify them. Uploaded documents are private to the professional and administrators.
        </Alert>
        <div className="flex flex-wrap items-center gap-3"><StatCard label="Listed professionals" value={String(listed ?? 0)} /><StatCard label="Needing attention" value={String(pending.length)} tone="bg-amber-50" /><ExpiryCheckButton /></div>
        {(expiring ?? []).length > 0 && (
          <section><h2 className="h2 mb-2">Credentials expiring within 60 days</h2>
            <ul className="card divide-y divide-line p-0">{(expiring ?? []).map((c) => { const sp = c.specialist as unknown as { full_name: string } | null; return <li key={c.id} className="flex justify-between gap-2 p-3 text-sm"><span>{sp?.full_name} · {c.title}</span><span className={c.expires_on! < new Date().toISOString().slice(0, 10) ? "text-red-700" : "text-amber-800"}>{c.expires_on}</span></li>; })}</ul>
          </section>
        )}
        <details className="card">
          <summary className="cursor-pointer font-semibold">Founding Professional Program ({founders.filter((f) => f.founding_professional).length})</summary>
          <p className="mt-2 text-sm text-muted">Founding Professionals are early, verified professionals who help shape LittleSteps. The badge is shown on their listing. It is free — professionals are never charged.</p>
          <ul className="mt-2 divide-y divide-line">{founders.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>{f.full_name}{f.founding_since ? <span className="text-xs text-muted"> · since {formatDateTime(f.founding_since)}</span> : null}</span>
              <FoundingToggle id={f.id} founding={f.founding_professional} />
            </li>))}
          </ul>
          {founders.length === 0 && <p className="mt-2 text-sm text-muted">No verified professionals yet.</p>}
        </details>
        <section className="space-y-4"><h2 className="h2">Review queue ({pending.length})</h2>
          {pending.length === 0 && <p className="text-sm text-muted">Nothing to review.</p>}
          {pending.map((r) => (
            <article key={r.id} className="card space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><h3 className="font-semibold">{r.full_name}{r.credentials_suffix ? `, ${r.credentials_suffix}` : ""} {r.is_seed && <Badge tone="amber">Sample</Badge>}</h3>
                  <p className="text-sm text-muted">{r.category?.name_en} · {r.user_id ? "portal account" : "admin-managed"} · updated {formatDateTime(r.updated_at)}</p>
                  <p className="text-xs text-muted">{[r.contact_phone, r.contact_email, r.website].filter(Boolean).join(" · ")}</p></div>
                <Badge tone={VERIFY_STATUS[r.status]?.tone ?? "gray"}>{VERIFY_STATUS[r.status]?.label.en ?? r.status}</Badge>
              </div>
              {r.category?.credential_hint && <p className="rounded-xl bg-cream p-2 text-xs"><b>What to check:</b> {r.category.credential_hint}</p>}
              {r.status_note && <p className="text-xs text-muted">Last note: {r.status_note}</p>}
              <div><h4 className="text-sm font-semibold">Credentials</h4>
                {r.credentials.length === 0 && <p className="text-sm text-muted">None added.</p>}
                <ul className="space-y-2">{r.credentials.map((c) => (
                  <li key={c.id} className="rounded-xl border border-line p-3 text-sm">
                    <div className="flex flex-wrap justify-between gap-2"><span><b>{c.title}</b>{c.is_primary && " (primary)"} · {CREDENTIAL_TYPES[c.credential_type]?.en} · {c.issuing_body}{c.credential_number ? ` · No. ${c.credential_number}` : ""}</span><Badge tone={VERIFY_STATUS[c.status]?.tone ?? "gray"}>{c.status}</Badge></div>
                    <p className="text-xs text-muted">Issued {c.issued_on ?? "—"} · expires {c.expires_on ?? "—"}{c.review_notes ? ` · ${c.review_notes}` : ""}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">{c.document_path ? <OpenCredentialDoc path={c.document_path} /> : <span className="text-xs text-amber-800">No document uploaded</span>}</div>
                    <CredentialReview id={c.id} />
                  </li>))}</ul>
              </div>
              {(r.clinics.length > 0 || r.services.length > 0 || r.hours.length > 0 || r.fee_min != null || r.payment_options.length > 0) && (
                <div className="space-y-1"><h4 className="text-sm font-semibold">Details shown to parents only once verified</h4>
                  {r.clinics.map((c) => <DetailVerify key={c.id} kind="clinic" id={c.id} verified={!!c.verified_at} label={`Clinic: ${c.name} — ${c.locations.map((l) => `${l.address_line}, ${l.city}, ${regionName(l.region)}`).join("; ")}${c.phone ? ` · ${c.phone}` : ""}`} />)}
                  {r.hours.map((h) => <DetailVerify key={h.id} kind="availability" id={h.id} verified={!!h.verified_at} label={`Hours: ${WEEKDAYS[h.weekday].en} ${h.start_time.slice(0, 5)}–${h.end_time.slice(0, 5)}`} />)}
                  {r.services.filter((v) => v.fee_min != null || v.fee_max != null).map((v) => <DetailVerify key={v.id} kind="service_fee" id={v.id} verified={!!v.fee_verified_at} label={`Fee: ${SERVICES[v.service]?.en} ${feeRange(v.fee_min, v.fee_max)}`} />)}
                  {(r.fee_min != null || r.fee_max != null) && <DetailVerify kind="fees" id={r.id} verified={!!r.fees_verified_at} label={`Consultation fee ${feeRange(r.fee_min, r.fee_max)}`} />}
                  {r.payment_options.length > 0 && <DetailVerify kind="payment" id={r.id} verified={!!r.payment_verified_at} label={`Payment: ${r.payment_options.map((p) => PAYMENTS[p] ?? p).join(", ")}`} />}
                </div>
              )}
              {r.user_id !== appUser.id && <div><h4 className="mb-1 text-sm font-semibold">Listing decision</h4><ListingReview id={r.id} /></div>}
              <Link href={`/specialists/${r.id}`} className="link text-sm">Preview listing →</Link>
            </article>
          ))}
        </section>
      </div>
    );
  } else if (tab === "guide") {
    const [{ data: content }, { data: questions }, { data: reviews }] = await Promise.all([
      supabase.from("developmental_guide_content").select("id,slug,section,title_en,review_status,reviewer_name,reviewer_credentials,last_reviewed,version").order("section").order("position"),
      supabase.from("developmental_guide_questions").select("id,key,text_en,review_status,reviewer_name,last_reviewed,version").order("position"),
      supabase.from("content_review_records").select("id,content_id,question_id,reviewer_name,reviewer_credentials,decision,comments,content_version,reviewed_on").order("created_at", { ascending: false }).limit(200),
    ]);
    const tone = (s: string) => (s === "approved" ? "sage" : s === "changes_requested" ? "red" : s === "in_review" ? "sky" : "amber") as "sage";
    body = (
      <div className="space-y-6">
        <Alert tone="info" title="Professional review">Every guide page and question is labelled &quot;awaiting professional review&quot; for parents until a qualified reviewer approves it here. Editing approved text sends it back for review automatically.</Alert>
        <section><h2 className="h2 mb-2">Guide pages ({(content ?? []).length})</h2>
          <ul className="space-y-2">{(content ?? []).map((c) => (
            <li key={c.id} className="card p-3 text-sm"><details><summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2"><span><b>{c.title_en}</b> <span className="text-muted">· {c.section} · v{c.version}</span></span><Badge tone={tone(c.review_status)}>{c.review_status.replace(/_/g, " ")}</Badge></summary>
              {c.reviewer_name && <p className="mt-1 text-xs text-muted">Approved by {c.reviewer_name}, {c.reviewer_credentials} on {c.last_reviewed}</p>}
              <ul className="mt-1 text-xs text-muted">{(reviews ?? []).filter((r) => r.content_id === c.id).map((r) => <li key={r.id}>{r.reviewed_on}: {r.reviewer_name} — {r.decision}{r.comments ? ` — ${r.comments}` : ""} (v{r.content_version})</li>)}</ul>
              <Link href={`/development/learn/${c.slug}`} className="link text-xs">Open page →</Link>
              <GuideReviewForm contentId={c.id} defaultName="" /></details></li>))}</ul>
        </section>
        <section><h2 className="h2 mb-2">Questionnaire items ({(questions ?? []).length})</h2>
          <ul className="space-y-2">{(questions ?? []).map((q) => (
            <li key={q.id} className="card p-3 text-sm"><details><summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2"><span>{q.text_en} <span className="text-muted">· v{q.version}</span></span><Badge tone={tone(q.review_status)}>{q.review_status.replace(/_/g, " ")}</Badge></summary>
              <ul className="mt-1 text-xs text-muted">{(reviews ?? []).filter((r) => r.question_id === q.id).map((r) => <li key={r.id}>{r.reviewed_on}: {r.reviewer_name} — {r.decision}{r.comments ? ` — ${r.comments}` : ""}</li>)}</ul>
              <GuideReviewForm questionId={q.id} defaultName="" /></details></li>))}</ul>
        </section>
      </div>
    );
  } else if (tab === "support") {
    const { data } = await supabase.from("support_requests").select("id,user_id,category,subject,body,status,admin_reply,replied_at,created_at").order("created_at", { ascending: false }).limit(300);
    const ids = [...new Set((data ?? []).map((r) => r.user_id))];
    const { data: us } = ids.length ? await supabase.from("users").select("id,email").in("id", ids) : { data: [] };
    const em = new Map((us ?? []).map((u) => [u.id, u.email as string]));
    body = <SupportAdmin rows={(data ?? []).map((r) => ({ ...r, email: em.get(r.user_id) ?? "deleted user" })) as SupportRow[]} />;
  } else if (tab === "recruitment") {
    const [{ data: prospects }, { data: acts }] = await Promise.all([
      supabase.from("recruitment_prospects").select("id,full_name,profession,clinic_name,city,email,phone,source,status,founding_candidate,next_follow_up,notes,specialist_id,created_at,updated_at").order("next_follow_up", { ascending: true, nullsFirst: false }).order("updated_at", { ascending: false }).limit(500),
      supabase.from("recruitment_activity").select("id,prospect_id,kind,body,from_status,to_status,created_at").order("created_at", { ascending: false }).limit(2000),
    ]);
    body = <RecruitmentCRM rows={(prospects ?? []) as ProspectRow[]} activity={(acts ?? []) as ProspectActivity[]} />;
  } else if (tab === "billing") {
    const [{ data: subs }, { data: pays }, { data: events }] = await Promise.all([
      supabase.from("subscriptions").select("id,user_id,billing_cycle,status,current_period_end,cancel_at_period_end,created_at").order("current_period_end", { ascending: false }).limit(300),
      supabase.from("payment_records").select("id,user_id,billing_cycle,amount_centavos,status,payment_method,paid_at,created_at").order("created_at", { ascending: false }).limit(300),
      supabase.from("payment_events").select("id,event_type,outcome,received_at").order("received_at", { ascending: false }).limit(50),
    ]);
    const ids = [...new Set([...(subs ?? []), ...(pays ?? [])].map((r) => r.user_id))];
    const { data: us } = ids.length ? await supabase.from("users").select("id,email").in("id", ids) : { data: [] };
    const em = new Map((us ?? []).map((u) => [u.id, u.email as string]));
    const tone = (s: string) => (s === "paid" || s === "active" ? "sage" : s === "pending" ? "amber" : s === "failed" ? "red" : "gray") as "sage" | "amber" | "red" | "gray";
    body = (
      <div className="space-y-5">
        <p className="rounded-2xl bg-sky/50 p-3 text-sm">Payments are processed by PayMongo. Plus is switched on only after PayMongo confirms the payment to our server (signed webhook + re-check). No card details are stored in LittleSteps. Refunds are made in the PayMongo dashboard.</p>
        <section><h2 className="h2 mb-2">Subscriptions ({(subs ?? []).length})</h2>
          {!(subs ?? []).length ? <p className="text-sm text-muted">No subscriptions yet.</p> : (
            <div className="card overflow-x-auto p-0"><table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="p-3">Account</th><th className="p-3">Cycle</th><th className="p-3">Status</th><th className="p-3">Period ends</th><th className="p-3">Renewal</th></tr></thead>
              <tbody>{(subs ?? []).map((r) => <tr key={r.id} className="border-b border-line/60"><td className="p-3">{em.get(r.user_id) ?? "—"}</td><td className="p-3">{humanize(r.billing_cycle)}</td><td className="p-3"><Badge tone={tone(r.status)}>{r.status}</Badge></td><td className="p-3">{formatDateTime(r.current_period_end)}</td><td className="p-3">{r.cancel_at_period_end ? "Cancelling" : "Reminders on"}</td></tr>)}</tbody>
            </table></div>
          )}
        </section>
        <section><h2 className="h2 mb-2">Payments</h2>
          {!(pays ?? []).length ? <p className="text-sm text-muted">No payments yet.</p> : (
            <div className="card overflow-x-auto p-0"><table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="p-3">Created</th><th className="p-3">Account</th><th className="p-3">Amount</th><th className="p-3">Status</th><th className="p-3">Method</th><th className="p-3">Paid</th></tr></thead>
              <tbody>{(pays ?? []).map((r) => <tr key={r.id} className="border-b border-line/60"><td className="p-3 whitespace-nowrap">{formatDateTime(r.created_at)}</td><td className="p-3">{em.get(r.user_id) ?? "—"}</td><td className="p-3">{peso(r.amount_centavos)} · {r.billing_cycle}</td><td className="p-3"><Badge tone={tone(r.status)}>{r.status}</Badge></td><td className="p-3">{r.payment_method ?? "—"}</td><td className="p-3">{r.paid_at ? formatDateTime(r.paid_at) : "—"}</td></tr>)}</tbody>
            </table></div>
          )}
        </section>
        <section><h2 className="h2 mb-2">Recent webhook events</h2>
          {!(events ?? []).length ? <p className="text-sm text-muted">No webhook events received yet.</p> : (
            <ul className="card divide-y divide-line p-0 text-sm">{(events ?? []).map((e) => <li key={e.id} className="flex flex-wrap justify-between gap-2 p-3"><span>{e.event_type}</span><span className="text-muted">{e.outcome ?? "received"} · {formatDateTime(e.received_at)}</span></li>)}</ul>
          )}
        </section>
      </div>
    );
  } else if (tab === "messages") {
    const { data: reports } = await supabase.from("message_reports").select("id,reason,details,status,created_at,admin_note,reviewed_at").order("created_at", { ascending: false }).limit(200);
    body = <MessageReports rows={reports ?? []} />;
  } else if (tab === "audit") {
    const { data } = await supabase.from("audit_logs").select("id,actor_id,action,table_name,record_id,child_id,details,created_at").order("created_at", { ascending: false }).limit(200);
    const actorIds = [...new Set((data ?? []).map((r) => r.actor_id).filter(Boolean))];
    const { data: actors } = actorIds.length ? await supabase.from("users").select("id,email").in("id", actorIds) : { data: [] };
    const email = new Map((actors ?? []).map((a) => [a.id, a.email]));
    body = (
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-sm">
          <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="p-3">When</th><th className="p-3">Actor</th><th className="p-3">Action</th><th className="p-3">Table</th><th className="p-3">Details</th></tr></thead>
          <tbody>{(data ?? []).map((r) => (
            <tr key={r.id} className="border-b border-line/60 align-top"><td className="p-3 whitespace-nowrap">{formatDateTime(r.created_at)}</td><td className="p-3">{r.actor_id ? email.get(r.actor_id) ?? r.actor_id.slice(0, 8) : "system"}</td><td className="p-3">{r.action}</td><td className="p-3">{r.table_name ?? "—"}</td><td className="max-w-xs p-3 font-mono text-xs break-all">{r.details ? JSON.stringify(r.details) : ""}</td></tr>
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
      <PageHeader title="Admin" emoji="🛡️" subtitle={viewOnly ? "View-only access to the admin tools." : isAdmin ? "Manage users, plans, content reviews and monitor the app." : "Review educational content and activities."} />
      <nav className="mb-4 flex gap-1 overflow-x-auto rounded-full bg-white p-1 shadow-[var(--shadow-soft)]" aria-label="Admin sections">
        {tabs.map((t) => <Link key={t.value} href={`/admin?tab=${t.value}`} aria-current={tab === t.value ? "page" : undefined} className={cn("min-h-11 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-medium", tab === t.value ? "bg-lavender-strong text-white" : "text-ink hover:bg-lavender-soft")}>{t.label}</Link>)}
      </nav>
      {viewOnly ? (
        <>
          <p className="mb-4 rounded-2xl bg-sky px-4 py-3 text-sm text-ink">👀 <strong>View only.</strong> You can look at everything here, but you can&apos;t change anything. Ask an admin if you need to make a change.</p>
          {/* Every button and field is disabled for viewers; the database refuses their changes anyway. */}
          <fieldset disabled className="min-w-0">{body}</fieldset>
        </>
      ) : body}
    </div>
  );
}
