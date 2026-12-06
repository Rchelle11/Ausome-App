import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PricingTable } from "@/components/billing/PricingTable";

export const metadata: Metadata = { title: "Pricing — LittleSteps", description: "LittleSteps is free to start. Plus adds more child profiles, Find a Specialist, booking, messages, Parent Circle and 300 AI Support Credits a month." };

export default async function PricingPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
      <main className="min-h-dvh bg-[radial-gradient(circle_at_top_left,#f7dde6_0,transparent_45%),radial-gradient(circle_at_bottom_right,#dceadf_0,transparent_45%)]">
        <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-lavender text-lg text-white" aria-hidden>👣</span>
            <span className="text-lg">Little<span className="text-lavender">Steps</span></span>
          </Link>
          {user ? <Link href="/billing" className="btn-primary">Upgrade</Link> : <Link href="/login" className="btn-ghost">Log in</Link>}
        </header>
        <div className="mx-auto max-w-5xl space-y-6 px-4 pb-16 pt-6 sm:px-6">
          <div className="text-center">
            <h1 className="text-3xl font-bold">Simple plans for every family</h1>
            <p className="mt-2 text-muted">Start free. Upgrade when you need more.</p>
          </div>
          <PricingTable lang="en" mode="public" />
        </div>
      </main>
  );
}
