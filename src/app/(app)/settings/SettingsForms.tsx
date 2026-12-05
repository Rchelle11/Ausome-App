"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { leaveSharedChild, updateProfile } from "@/lib/actions/settings";
import { ConfirmButton, useToast } from "@/components/ui";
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
