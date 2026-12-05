"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";
import { Alert, Spinner } from "@/components/ui";

const email = z.string().trim().email("Enter a valid email");
const password = z.string().min(8, "At least 8 characters").max(72);

function FieldError({ msg }: { msg?: string }) {
  return msg ? <p className="mt-1 text-xs text-red-600">{msg}</p> : null;
}

function safeNext(n: string | null) {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ email, password: z.string().min(1, "Enter your password") })) });
  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit(async (v) => {
      setError(null);
      const { error } = await createClient().auth.signInWithPassword(v);
      if (error) return setError(error.message === "Invalid login credentials" ? "Email or password is incorrect." : error.message);
      router.push(safeNext(params.get("next")));
      router.refresh();
    })}>
      <h1 className="h2">Welcome back</h1>
      {params.get("error") && <Alert tone="danger">{params.get("error")}</Alert>}
      <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" className="input" {...register("email")} /><FieldError msg={errors.email?.message} /></div>
      <div><label className="label" htmlFor="password">Password</label><input id="password" type="password" autoComplete="current-password" className="input" {...register("password")} /><FieldError msg={errors.password?.message} /></div>
      {error && <Alert tone="danger">{error}</Alert>}
      <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting && <Spinner />}Log in</button>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="text-lavender-dark hover:underline">Forgot password?</Link>
        <Link href={`/signup${params.get("next") ? `?next=${encodeURIComponent(params.get("next")!)}` : ""}`} className="text-lavender-dark hover:underline">Create account</Link>
      </div>
    </form>
  );
}

const signupSchema = z.object({
  display_name: z.string().trim().min(1, "Tell us your name").max(80),
  email, password,
  language: z.enum(["en", "fil"]),
  consent: z.literal(true, { message: "Please confirm to continue" }),
});

export function SignupForm() {
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const router = useRouter();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(signupSchema), defaultValues: { language: "en" as const, display_name: "", email: "", password: "", consent: false as unknown as true } });
  if (sent) return <Alert tone="success" title="Check your email">We sent you a confirmation link. Open it to activate your account.</Alert>;
  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit(async (v) => {
      setError(null);
      const next = safeNext(params.get("next"));
      const { data, error } = await createClient().auth.signUp({
        email: v.email, password: v.password,
        options: { data: { display_name: v.display_name, language: v.language }, emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      });
      if (error) return setError(error.message);
      if (data.session) { router.push(next === "/dashboard" ? "/children/new" : next); router.refresh(); } else setSent(true);
    })}>
      <h1 className="h2">Create your account</h1>
      <div><label className="label" htmlFor="display_name">Your name</label><input id="display_name" className="input" autoComplete="name" {...register("display_name")} /><FieldError msg={errors.display_name?.message} /></div>
      <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" className="input" {...register("email")} /><FieldError msg={errors.email?.message} /></div>
      <div><label className="label" htmlFor="password">Password</label><input id="password" type="password" autoComplete="new-password" className="input" {...register("password")} /><FieldError msg={errors.password?.message} /></div>
      <div><label className="label" htmlFor="language">Language / Wika</label>
        <select id="language" className="input" {...register("language")}><option value="en">English</option><option value="fil">Filipino</option></select></div>
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#9b83c9]" {...register("consent")} />
        <span>I understand LittleSteps helps me record observations and learn. It does not diagnose conditions or replace professional care.</span></label>
      <FieldError msg={errors.consent?.message} />
      {error && <Alert tone="danger">{error}</Alert>}
      <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting && <Spinner />}Create account</button>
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

export function ResetPasswordForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const schema = z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit(async (v) => {
      setError(null);
      const { error } = await createClient().auth.updateUser({ password: v.password });
      if (error) return setError(error.message);
      router.push("/dashboard");
      router.refresh();
    })}>
      <h1 className="h2">Choose a new password</h1>
      <div><label className="label" htmlFor="password">New password</label><input id="password" type="password" autoComplete="new-password" className="input" {...register("password")} /><FieldError msg={errors.password?.message} /></div>
      <div><label className="label" htmlFor="confirm">Confirm password</label><input id="confirm" type="password" autoComplete="new-password" className="input" {...register("confirm")} /><FieldError msg={errors.confirm?.message} /></div>
      {error && <Alert tone="danger">{error}</Alert>}
      <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting && <Spinner />}Update password</button>
    </form>
  );
}
