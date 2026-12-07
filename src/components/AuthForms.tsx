"use client";

import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";
import { Eye, EyeOff } from "lucide-react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Alert, Spinner } from "@/components/ui";
import { registerParent } from "@/lib/actions/signup";

const email = z.string().trim().email("Enter a valid email");
const password = z.string().min(8, "At least 8 characters").max(72);

function FieldError({ msg }: { msg?: string }) {
  return msg ? <p className="mt-1 text-xs text-red-600">{msg}</p> : null;
}

/** A password field with a show/hide button, so people can check what they typed. */
function PasswordInput({ id, autoComplete, reg }: { id: string; autoComplete: string; reg: UseFormRegisterReturn }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? "text" : "password"} autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} className="input pr-12" {...reg} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-2xl text-muted hover:text-ink">
        {show ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
      </button>
    </div>
  );
}

function safeNext(n: string | null) {
  return n && /^\/[A-Za-z0-9\-_/?=&%.]*$/.test(n) && !n.startsWith("//") && !n.includes("*") ? n : "/";
}

export function LoginForm() {
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ email, password: z.string().min(1, "Enter your password") })) });
  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit(async (v) => {
      setError(null);
      const { error } = await createClient().auth.signInWithPassword(v);
      if (error) return setError(error.message === "Invalid login credentials" ? "Email or password is incorrect." : error.message);
      // Full page load so the new session cookie is picked up everywhere.
      window.location.assign(safeNext(params.get("next")));
    })}>
      <h1 className="h2">Welcome back</h1>
      {params.get("error") && <Alert tone="danger">{params.get("error")}</Alert>}
      <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" className="input" {...register("email")} /><FieldError msg={errors.email?.message} /></div>
      <div><label className="label" htmlFor="password">Password</label><PasswordInput id="password" autoComplete="current-password" reg={register("password")} /><FieldError msg={errors.password?.message} /></div>
      {error && <Alert tone="danger">{error}</Alert>}
      <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting && <Spinner />}Log in</button>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="text-lavender-dark hover:underline">Forgot password?</Link>
        <Link href={`/signup${params.get("next") ? `?next=${encodeURIComponent(params.get("next")!)}` : ""}`} className="text-lavender-dark hover:underline">Create account</Link>
      </div>
    </form>
  );
}

const phoneRe = /^\+?[0-9][0-9 ()-]{6,19}$/;
const signupBase = {
  display_name: z.string().trim().min(2, "Enter your full name").max(80),
  email, password, confirm: z.string(),
  terms: z.literal(true, { message: "Please agree to the Terms and Privacy Policy" }),
};
const parentSchema = z.object({
  ...signupBase,
  phone: z.string().trim().max(40).refine((v) => v === "" || phoneRe.test(v), "Enter a valid contact number, or leave it blank"),
  consent: z.literal(true, { message: "Please confirm to continue" }),
}).refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });
const professionalSchema = z.object({
  ...signupBase,
  phone: z.string().trim().max(40).refine((v) => phoneRe.test(v), "Enter a contact number parents and our team can reach"),
  category: z.string(),
  consent: z.literal(true, { message: "Please agree to the professional terms" }),
}).refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });

type SignupValues = { display_name: string; email: string; password: string; confirm: string; terms: true; phone: string; consent: true; category?: string };

/**
 * Account sign-up. The account type is fixed by the page (parent or professional) and sent as
 * sign-up metadata; the database sets the role from it and never grants staff roles at sign-up.
 */
export function AccountSignupForm({ type, categories = [] }: { type: "parent" | "professional"; categories?: { id: string; label: string }[] }) {
  const pro = type === "professional";
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { register, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = useForm<SignupValues>({
    resolver: zodResolver(pro ? professionalSchema : parentSchema) as never,
    defaultValues: { display_name: "", email: "", password: "", confirm: "", phone: "", category: "", terms: false as unknown as true, consent: false as unknown as true },
  });
  if (sentTo) {
    return (
      <div className="space-y-4 text-center">
        <p className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage text-2xl" aria-hidden>📬</p>
        <h1 className="h2">Check your email</h1>
        <p className="text-sm text-muted">We sent a confirmation link to <strong className="text-ink">{sentTo}</strong>. Open it on this device to activate your account.</p>
        <p className="text-sm text-muted">{pro
          ? "After you confirm, you will continue your professional registration: licence, credentials, clinic and schedule. Our team reviews everything before your profile is shown to parents."
          : "After you confirm, we will set up your profile and your child's profile together."}</p>
        <p className="text-xs text-muted">No email after a few minutes? Check your spam folder, or <Link href="/login" className="text-lavender-dark hover:underline">log in</Link> if you already confirmed.</p>
      </div>
    );
  }
  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit(async (v) => {
      setError(null);
      // Profession is chosen here when the list loaded; otherwise in the first registration step.
      if (pro && categories.length > 0 && !v.category) return setFieldError("category", { message: "Choose your profession" });
      const next = pro ? "/pro/register" : "/";
      // Parents get in straight away: no email confirmation step.
      if (!pro) {
        const r = await registerParent({ display_name: v.display_name, email: v.email, password: v.password, phone: v.phone });
        if (!r.ok) return setError(r.error);
        return window.location.assign(r.signedIn ? next : "/login");
      }
      const meta: Record<string, string> = { account_type: type, display_name: v.display_name };
      if (v.phone) meta.phone = v.phone;
      if (pro && v.category) meta.category = v.category;
      const { data, error } = await createClient().auth.signUp({
        email: v.email, password: v.password,
        options: { data: meta, emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      });
      if (error) return setError(error.message);
      if (data.session) window.location.assign(next); else setSentTo(v.email);
    })}>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-lavender-dark">{pro ? "Professional account" : "Parent account"}</p>
        <h1 className="h2">{pro ? "Join as a Doctor / Specialist" : "Create your parent account"}</h1>
        <p className="mt-1 text-sm text-muted">{pro ? "Free for professionals, always. You will add your licence and credentials after confirming your email." : "Free to start. You can upgrade to Plus any time."}</p>
      </div>
      <div><label className="label" htmlFor="display_name">{pro ? "Full name (as on your licence)" : "Full name"}</label><input id="display_name" className="input" autoComplete="name" {...register("display_name")} /><FieldError msg={errors.display_name?.message} /></div>
      <div><label className="label" htmlFor="email">{pro ? "Professional email" : "Email"}</label><input id="email" type="email" autoComplete="email" className="input" {...register("email")} /><FieldError msg={errors.email?.message} /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="password">Password</label><PasswordInput id="password" autoComplete="new-password" reg={register("password")} /><FieldError msg={errors.password?.message} /></div>
        <div><label className="label" htmlFor="confirm">Confirm password</label><PasswordInput id="confirm" autoComplete="new-password" reg={register("confirm")} /><FieldError msg={errors.confirm?.message} /></div>
      </div>
      <div><label className="label" htmlFor="phone">Contact number{pro ? "" : <span className="font-normal text-muted"> (optional)</span>}</label><input id="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="09XX XXX XXXX" className="input" {...register("phone")} /><FieldError msg={errors.phone?.message} /></div>
      {pro && categories.length > 0 && (
        <div><label className="label" htmlFor="category">Profession</label>
          <select id="category" className="input" {...register("category")}>
            <option value="">Choose…</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <FieldError msg={errors.category?.message} /></div>
      )}
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#9b83c9]" {...register("terms")} />
        <span>I agree to the <Link href="/terms" target="_blank" className="text-lavender-dark underline">Terms of Use</Link> and <Link href="/privacy" target="_blank" className="text-lavender-dark underline">Privacy Policy</Link>.</span></label>
      <FieldError msg={errors.terms?.message} />
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#9b83c9]" {...register("consent")} />
        <span>{pro
          ? <>I agree to the <Link href="/terms#professionals" target="_blank" className="text-lavender-dark underline">professional terms</Link>: the details and documents I submit are true and mine, my profile is shown to parents only after LittleSteps verifies my credentials, and I will not use LittleSteps to diagnose a child without a proper consultation.</>
          : "I understand LittleSteps helps me record observations and learn. It does not diagnose conditions or replace professional care."}</span></label>
      <FieldError msg={errors.consent?.message} />
      {error && <Alert tone="danger">{error}</Alert>}
      <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting && <Spinner />}{pro ? "Create professional account" : "Create parent account"}</button>
      <p className="text-center text-sm text-muted">Parent and professional accounts are separate. <Link href="/signup" className="text-lavender-dark hover:underline">Change account type</Link></p>
      <p className="text-center text-sm">Already have an account? <Link href="/login" className="text-lavender-dark hover:underline">Log in</Link></p>
    </form>
  );
}

export function ForgotForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ email })) });
  if (sent) return <Alert tone="success" title="Email sent">If an account exists for that email, you&apos;ll receive a reset link shortly.</Alert>;
  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit(async (v) => {
      setError(null);
      const { error } = await createClient().auth.resetPasswordForEmail(v.email, { redirectTo: `${window.location.origin}/auth/callback?next=/reset-password` });
      if (error) return setError(error.message);
      setSent(true);
    })}>
      <h1 className="h2">Reset your password</h1>
      <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" className="input" {...register("email")} /><FieldError msg={errors.email?.message} /></div>
      {error && <Alert tone="danger">{error}</Alert>}
      <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting && <Spinner />}Send reset link</button>
      <p className="text-center text-sm"><Link href="/login" className="text-lavender-dark hover:underline">Back to log in</Link></p>
    </form>
  );
}

export function ResetPasswordForm({ welcome = false }: { welcome?: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const schema = z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit(async (v) => {
      setError(null);
      const { error } = await createClient().auth.updateUser({ password: v.password });
      if (error) return setError(error.message);
      window.location.assign("/");
    })}>
      {welcome ? <div><h1 className="h2">Welcome to LittleSteps!</h1><p className="mt-1 text-sm text-muted">You were invited by the LittleSteps team. Choose a password to finish setting up your account.</p></div>
        : <h1 className="h2">Choose a new password</h1>}
      <div><label className="label" htmlFor="password">New password</label><PasswordInput id="password" autoComplete="new-password" reg={register("password")} /><FieldError msg={errors.password?.message} /></div>
      <div><label className="label" htmlFor="confirm">Confirm password</label><PasswordInput id="confirm" autoComplete="new-password" reg={register("confirm")} /><FieldError msg={errors.confirm?.message} /></div>
      {error && <Alert tone="danger">{error}</Alert>}
      <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting && <Spinner />}Update password</button>
    </form>
  );
}
