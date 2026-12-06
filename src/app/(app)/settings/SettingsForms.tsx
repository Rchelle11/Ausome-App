"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { leaveSharedChild, updateProfile } from "@/lib/actions/settings";
import { Button, ConfirmButton, useToast } from "@/components/ui";
import { saveNotificationPreferences } from "@/lib/actions/messages";
import { deleteMyAccount } from "@/lib/actions/platform";
import type { ParentProfile } from "@/lib/session";

const profileSchema = z.object({
  display_name: z.string().trim().min(1, "Please enter your name").max(80),
  language: z.enum(["en", "fil"]),
  phone: z.string().trim().max(30).optional(),
  timezone: z.string().trim().min(1).max(60),
});

export function ProfileForm({ profile }: { profile: ParentProfile }) {
  const toast = useToast();
  const router = useRouter();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { display_name: profile.display_name, language: profile.language, phone: profile.phone ?? "", timezone: profile.timezone },
  });
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={handleSubmit(async (v) => {
      const r = await updateProfile(v);
      if (r.ok) { toast("Profile saved"); router.refresh(); } else toast(r.error, "error");
    })}>
      <label><span className="label">Your name</span><input className="input" {...register("display_name")} />{errors.display_name && <span className="text-xs text-red-600">{errors.display_name.message}</span>}</label>
      <label><span className="label">Language / Wika</span><select className="input" {...register("language")}><option value="en">English</option><option value="fil">Filipino</option></select></label>
      <label><span className="label">Phone (optional)</span><input className="input" {...register("phone")} /></label>
      <label><span className="label">Time zone</span><select className="input" {...register("timezone")}>
        {["Asia/Manila", "Asia/Singapore", "Asia/Dubai", "Asia/Tokyo", "Australia/Sydney", "Europe/London", "America/New_York", "America/Los_Angeles", "Pacific/Honolulu"].map((z) => <option key={z}>{z}</option>)}
      </select></label>
      <div className="sm:col-span-2"><button className="btn-primary" disabled={isSubmitting}>{isSubmitting ? "Saving…" : "Save profile"}</button></div>
    </form>
  );
}

const pwSchema = z.object({ password: z.string().min(8, "At least 8 characters"), confirm: z.string() }).refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });

export function PasswordForm() {
  const toast = useToast();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof pwSchema>>({ resolver: zodResolver(pwSchema) });
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={handleSubmit(async (v) => {
      const { error } = await createClient().auth.updateUser({ password: v.password });
      if (error) toast(error.message, "error"); else { toast("Password updated"); reset(); }
    })}>
      <label><span className="label">New password</span><input type="password" autoComplete="new-password" className="input" {...register("password")} />{errors.password && <span className="text-xs text-red-600">{errors.password.message}</span>}</label>
      <label><span className="label">Confirm password</span><input type="password" autoComplete="new-password" className="input" {...register("confirm")} />{errors.confirm && <span className="text-xs text-red-600">{errors.confirm.message}</span>}</label>
      <div className="sm:col-span-2"><button className="btn-soft" disabled={isSubmitting}>{isSubmitting ? "Updating…" : "Update password"}</button></div>
    </form>
  );
}

export function LeaveButton({ id }: { id: string }) {
  const toast = useToast();
  const router = useRouter();
  return (
    <ConfirmButton className="btn-danger min-h-9" message="Remove your access to this child? The parent would need to invite you again." onConfirm={async () => {
      const r = await leaveSharedChild(id);
      if (r.ok) { toast("Access removed"); router.refresh(); } else toast(r.error, "error");
    }}>Remove my access</ConfirmButton>
  );
}

export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button className="btn-soft" disabled={busy} onClick={async () => { setBusy(true); await createClient().auth.signOut(); window.location.href = "/login"; }}>
      <LogOut className="h-4 w-4" />Sign out
    </button>
  );
}

export type NotifPrefs = {
  messages: boolean; appointments: boolean; community: boolean; subscription: boolean; verification: boolean; reminders: boolean;
  email_enabled: boolean; email_messages: boolean; email_appointments: boolean;
};
const PREF_ROWS: { key: keyof NotifPrefs; label: string; hint: string }[] = [
  { key: "messages", label: "Messages", hint: "New messages from professionals or parents" },
  { key: "appointments", label: "Appointments", hint: "Booking replies, confirmations and changes" },
  { key: "community", label: "Parent Circle", hint: "Replies and activity in groups you joined" },
  { key: "subscription", label: "Subscription", hint: "Renewals, payments and plan changes" },
  { key: "verification", label: "Verification", hint: "Updates on professional verification" },
  { key: "reminders", label: "Reminders", hint: "Routine and appointment reminders you set" },
];

export function NotificationPrefsForm({ initial }: { initial: NotifPrefs }) {
  const [v, setV] = useState<NotifPrefs>(initial);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const toggle = (k: keyof NotifPrefs) => setV((c) => ({ ...c, [k]: !c[k] }));
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      const r = await saveNotificationPreferences(v); setBusy(false);
      if (!r.ok) toast(r.error, "error"); else toast("Notification settings saved");
    }}>
      <fieldset className="space-y-1">
        <legend className="label">In-app notifications</legend>
        {PREF_ROWS.map((r) => (
          <label key={r.key} className="flex min-h-11 items-center gap-3 rounded-xl px-2 py-1 hover:bg-lavender-soft/40">
            <input type="checkbox" checked={v[r.key]} onChange={() => toggle(r.key)} className="h-5 w-5 accent-[var(--color-lavender-strong)]" />
            <span><span className="block text-sm font-medium">{r.label}</span><span className="block text-xs text-muted">{r.hint}</span></span>
          </label>
        ))}
        <p className="px-2 text-xs text-muted">Safety and account notices are always shown.</p>
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="label">Email (optional)</legend>
        <label className="flex min-h-11 items-center gap-3 px-2"><input type="checkbox" checked={v.email_enabled} onChange={() => toggle("email_enabled")} className="h-5 w-5 accent-[var(--color-lavender-strong)]" /><span className="text-sm font-medium">Also send me emails</span></label>
        {v.email_enabled && (
          <div className="ml-8 space-y-1">
            <label className="flex min-h-10 items-center gap-3"><input type="checkbox" checked={v.email_messages} onChange={() => toggle("email_messages")} className="h-4 w-4 accent-[var(--color-lavender-strong)]" /><span className="text-sm">New messages</span></label>
            <label className="flex min-h-10 items-center gap-3"><input type="checkbox" checked={v.email_appointments} onChange={() => toggle("email_appointments")} className="h-4 w-4 accent-[var(--color-lavender-strong)]" /><span className="text-sm">Appointment updates</span></label>
          </div>
        )}
        <p className="px-2 text-xs text-muted">Email delivery isn&apos;t switched on for LittleSteps yet. Your choice is saved and will be used once it is.</p>
      </fieldset>
      <Button type="submit" loading={busy}>Save notification settings</Button>
    </form>
  );
}

export function DeleteAccountForm({ email }: { email: string }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [requested, setRequested] = useState(false);
  if (requested) {
    return <p className="rounded-xl bg-sky/50 p-3 text-sm">Your deletion request was sent to the LittleSteps team. We&apos;ll confirm in <a href="/support" className="link">Help &amp; support</a> once it&apos;s done.</p>;
  }
  if (!open) return <Button variant="danger" onClick={() => setOpen(true)}>Delete my account…</Button>;
  return (
    <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/60 p-3">
      <p className="text-sm">This permanently deletes your account, your children&apos;s profiles and all their records, notes, uploads, routines and reports. Records you shared with professionals stop being shared. Download a copy first if you want to keep anything. <strong>This cannot be undone.</strong></p>
      <label className="block"><span className="label">Type your email to confirm</span>
        <input className="input" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={email} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" loading={busy} disabled={typed.trim().toLowerCase() !== email.toLowerCase()} onClick={async () => {
          setBusy(true);
          const r = await deleteMyAccount(typed);
          setBusy(false);
          if (!r.ok) { toast(r.error, "error"); return; }
          if (r.data?.mode === "requested") { setRequested(true); return; }
          window.location.href = "/login";
        }}>Permanently delete</Button>
        <Button variant="ghost" onClick={() => { setOpen(false); setTyped(""); }}>Cancel</Button>
      </div>
    </div>
  );
}
