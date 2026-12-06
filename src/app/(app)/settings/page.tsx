import Link from "next/link";
import { getPlan, getSession } from "@/lib/session";
import { formatDate, humanize } from "@/lib/utils";
import { PageHeader } from "@/components/ui/server";
import { Badge } from "@/components/ui";
import { ProfileForm, PasswordForm, LeaveButton, SignOutButton, NotificationPrefsForm, DeleteAccountForm, type NotifPrefs } from "./SettingsForms";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase, user, appUser, profile } = await getSession();
  const { plus } = await getPlan();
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
      <section className="card scroll-mt-20" id="plan">
        <h2 className="h2 mb-1">Plan</h2>
        <p className="mb-3 text-sm text-muted">Your current plan: <strong>{plus ? "Plus" : "Free"}</strong>. Free includes 1 child profile and 20 AI Support Credits a month; Plus adds up to 10 children, Find a Specialist, booking, messages, Parent Circle and 300 credits a month.</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/billing" className="btn-secondary">Plan and billing</Link>
          {!plus && <Link href="/billing" className="btn-primary">Upgrade to Plus</Link>}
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
      <section className="card scroll-mt-20 space-y-4" id="privacy">
        <div>
          <h2 className="h2 mb-1">Privacy and your data</h2>
          <p className="text-sm text-muted">Your child&apos;s information belongs to you. Under the Philippine Data Privacy Act (RA 10173) you can get a copy of your data, ask us to correct it, or delete it. LittleSteps never sells your data, and professionals only see records you choose to share.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href="/api/account/export" className="btn-secondary" download>Download my data (JSON)</a>
          <Link href="/support?topic=privacy" className="btn-ghost">Ask a privacy question</Link>
        </div>
        <p className="text-xs text-muted">The download includes your profile, children, records, routines, notes, messages you sent and your bookings. It does not include files themselves — open them from each child&apos;s profile.</p>
        <div className="border-t border-line pt-4">
          <h3 className="mb-2 font-semibold">Delete account</h3>
          <DeleteAccountForm email={appUser.email ?? ""} />
        </div>
      </section>
      <section className="card flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="h2">Sign out</h2><p className="text-xs text-muted">Account created {formatDate(user.created_at)}</p></div>
        <SignOutButton />
      </section>
    </div>
  );
}
