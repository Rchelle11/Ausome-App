import { getSession } from "@/lib/session";
import { formatDate, humanize } from "@/lib/utils";
import { PageHeader } from "@/components/ui/server";
import { Badge } from "@/components/ui";
import { ProfileForm, PasswordForm, LeaveButton, SignOutButton, NotificationPrefsForm, type NotifPrefs } from "./SettingsForms";

export const metadata = { title: "Settings" };

const PLANS = [
  { tier: "free", name: "Free", children: "1 child", ai: "20 AI messages / month", extras: "All trackers, AAC board, CalmSteps guides, reports" },
  { tier: "premium", name: "Premium", children: "Up to 5 children", ai: "300 AI messages / month", extras: "Everything in Free, plus premium activity content" },
  { tier: "family", name: "Family", children: "Up to 10 children", ai: "600 AI messages / month", extras: "Everything in Premium, for larger families and care teams" },
];

export default async function SettingsPage() {
  const { supabase, user, appUser, profile } = await getSession();
  const [{ data: shared }, { data: prefs }] = await Promise.all([
    supabase.from("caregiver_permissions").select("id,role,permission_level,areas,status,child_profiles(name)").eq("user_id", user.id).eq("status", "active"),
    supabase.from("notification_preferences").select("messages,appointments,community,subscription,verification,reminders,email_enabled,email_messages,email_appointments").eq("user_id", user.id).maybeSingle(),
  ]);
  const notifPrefs: NotifPrefs = prefs ?? { messages: true, appointments: true, community: true, subscription: true, verification: true, reminders: true, email_enabled: false, email_messages: false, email_appointments: true };
  return (
    <div className="space-y-5">
      <PageHeader title="Settings" emoji="⚙️" subtitle="Your profile, language, password and plan." />
      <section className="card">
        <h2 className="h2 mb-3">Profile</h2>
        <p className="mb-3 text-sm text-muted">Signed in as <strong>{appUser.email}</strong>{appUser.app_role !== "parent" && <> · <Badge tone="sky">{humanize(appUser.app_role)}</Badge></>}</p>
        <ProfileForm profile={profile} />
      </section>
      <section className="card scroll-mt-20" id="notifications">
        <h2 className="h2 mb-3">Notifications</h2>
        <NotificationPrefsForm initial={notifPrefs} />
      </section>
      <section className="card">
        <h2 className="h2 mb-3">Change password</h2>
        <PasswordForm />
      </section>
      <section className="card">
        <h2 className="h2 mb-1">Plan</h2>
        <p className="mb-3 text-sm text-muted">Your current plan: <strong>{PLANS.find((p) => p.tier === appUser.subscription_tier)?.name ?? humanize(appUser.subscription_tier)}</strong>. Online payment isn&apos;t available yet — plan changes are made by the LittleSteps team.</p>
        <div className="grid gap-3 md:grid-cols-3">
          {PLANS.map((p) => (
            <div key={p.tier} className={`rounded-2xl border p-4 ${p.tier === appUser.subscription_tier ? "border-lavender bg-lavender-soft" : "border-line"}`}>
              <div className="mb-1 flex items-center justify-between"><span className="font-semibold">{p.name}</span>{p.tier === appUser.subscription_tier && <Badge tone="lavender">Current</Badge>}</div>
              <ul className="space-y-1 text-sm text-muted"><li>{p.children}</li><li>{p.ai}</li><li>{p.extras}</li></ul>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Demo children don&apos;t count toward the child limit.</p>
      </section>
      <section className="card">
        <h2 className="h2 mb-3">Children shared with me</h2>
        {!shared?.length ? <p className="text-sm text-muted">No one has shared a child profile with you.</p> : (
          <ul className="space-y-2">
            {shared.map((s) => {
              const c = (Array.isArray(s.child_profiles) ? s.child_profiles[0] : s.child_profiles) as { name: string } | null;
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3 text-sm">
                  <div><div className="font-medium">{c?.name ?? "Child"}</div><div className="text-xs text-muted">{humanize(s.role)} · {s.permission_level === "edit" ? "Can add & edit" : "View only"}{s.areas ? ` · ${(s.areas as string[]).map(humanize).join(", ")}` : " · All areas"}</div></div>
                  <LeaveButton id={s.id} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="card flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="h2">Sign out</h2><p className="text-xs text-muted">Account created {formatDate(user.created_at)}</p></div>
        <SignOutButton />
      </section>
    </div>
  );
}
