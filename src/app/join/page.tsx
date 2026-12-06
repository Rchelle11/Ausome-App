import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Join the LittleSteps Professional Network",
  description: "Connect with parents and help make child development support more accessible.",
};

const BENEFITS = [
  { icon: "🔎", title: "Be found by parents near you", body: "Parents search by profession, location, language and concern. A verified listing shows your services, clinics and schedule." },
  { icon: "🗓️", title: "Manage appointment requests", body: "Receive requests in one place. Accept, decline or suggest another time. Nothing is confirmed until you confirm it." },
  { icon: "📄", title: "See records parents choose to share", body: "Parents can share selected observations with you for a limited time. Every view is logged and parents can stop sharing at any time." },
  { icon: "✅", title: "A verified badge parents can trust", body: "Our team checks your licence and credentials before your listing goes live, so parents know who they are contacting." },
  { icon: "💜", title: "Free for professionals", body: "Joining, listing and verification are free. You are never charged to be verified." },
];

const STEPS = [
  ["Basic information", "Your name, profession and contact details."],
  ["Professional details", "Focus areas, languages, experience and a short bio."],
  ["Clinic and schedule", "Where and when you see patients, and your fees."],
  ["Documents", "Your PRC licence and other credentials, stored privately."],
  ["Review and submit", "Check everything, then send it for verification."],
];

export default async function JoinPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: me } = user ? await supabase.from("users").select("app_role").eq("id", user.id).maybeSingle() : { data: null };
  // Professional accounts are separate from parent accounts: a signed-in parent needs a new account.
  const parentSignedIn = !!user && me?.app_role !== "professional" && me?.app_role !== "admin";
  const start = user && !parentSignedIn ? "/pro/register" : "/signup/professional";

  return (
    <main className="min-h-dvh bg-[radial-gradient(circle_at_top_left,#f7dde6_0,transparent_45%),radial-gradient(circle_at_bottom_right,#dceadf_0,transparent_45%)]">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-bold">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-lavender text-lg text-white" aria-hidden>👣</span>
          <span className="text-lg">Little<span className="text-lavender">Steps</span></span>
        </Link>
        {!user && <Link href="/login?next=%2Fpro%2Fregister" className="btn-ghost">Log in</Link>}
      </header>

      <section className="mx-auto max-w-5xl px-4 pb-10 pt-6 text-center sm:px-6 sm:pt-12">
        <p className="mb-3 inline-block rounded-full bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-lavender-dark">Join the LittleSteps Professional Network</p>
        <h1 className="mx-auto max-w-3xl text-3xl font-bold leading-tight sm:text-5xl">Be Part of a Community That Supports Every Child.</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-muted">Connect with parents and help make child development support more accessible.</p>
        <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href={start} className="btn-primary px-6">Start your free registration</Link>
          <a href="#how" className="btn-secondary px-6">How it works</a>
        </div>
        <p className="mt-3 text-sm text-muted">Takes about 15 minutes. You can save a draft and finish later.</p>
        {parentSignedIn && <p className="mx-auto mt-3 max-w-xl rounded-2xl bg-white/80 px-4 py-2 text-sm text-muted">You are signed in with a parent account. Professional accounts are separate: log out, then create a professional account with your professional email.</p>}
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-12 sm:px-6" aria-labelledby="benefits">
        <h2 id="benefits" className="h2 mb-4 text-center">Why join</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map((b) => (
            <li key={b.title} className="card">
              <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-lavender-soft text-xl" aria-hidden>{b.icon}</span>
              <h3 className="font-semibold">{b.title}</h3>
              <p className="mt-1 text-sm text-muted">{b.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="how" className="mx-auto max-w-3xl scroll-mt-6 px-4 pb-12 sm:px-6" aria-labelledby="how-title">
        <h2 id="how-title" className="h2 mb-4 text-center">How registration works</h2>
        <ol className="space-y-3">
          {STEPS.map(([t, b], i) => (
            <li key={t} className="card flex gap-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lavender font-bold text-white">{i + 1}</span>
              <span><span className="block font-semibold">{t}</span><span className="text-sm text-muted">{b}</span></span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-center text-sm text-muted">After you submit, our team checks your credentials. We may ask for more information. Your listing appears to parents only once it is verified.</p>
      </section>

      <section className="mx-auto max-w-3xl px-4 pb-12 sm:px-6">
        <div className="card bg-lavender-soft/70 text-center">
          <h2 className="h2">Founding Professional Program</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm">Professionals who join and are verified while LittleSteps is starting out can be recognised as Founding Professionals and help shape the tools we build for clinics and therapists.</p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 pb-16 text-center sm:px-6">
        <h2 className="h2">Who can join</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-muted">Developmental pediatricians, general pediatricians, child neurologists, child psychiatrists, psychologists, speech, occupational and physical therapists, behavior specialists and special education teachers practising in the Philippines.</p>
        <Link href={start} className="btn-primary mt-6 px-6">Start your free registration</Link>
        <p className="mx-auto mt-8 max-w-xl text-xs text-muted">LittleSteps is a parent support app. It does not diagnose or give medical advice, and it does not replace professional care.</p>
      </section>
    </main>
  );
}
