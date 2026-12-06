import type { ReactNode } from "react";
import Link from "next/link";

/** Shared frame for the public Terms and Privacy pages. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-[radial-gradient(circle_at_top_left,#ece6ff_0,transparent_45%),radial-gradient(circle_at_bottom_right,#e1efff_0,transparent_45%)] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="mb-6 flex w-fit items-center gap-2 font-bold">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-lavender text-white" aria-hidden>👣</span>
          <span className="text-lg">Little<span className="text-lavender">Steps</span></span>
        </Link>
        <article className="card space-y-5 p-6 text-sm leading-relaxed sm:p-10 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
          <header>
            <h1 className="text-3xl font-bold">{title}</h1>
            <p className="mt-1 text-xs text-muted">Last updated {updated}</p>
          </header>
          {children}
          <p className="border-t border-line pt-4 text-xs text-muted">
            Questions? Signed-in users can reach us from Support in the app. See also our{" "}
            <Link href="/terms" className="text-lavender-dark underline">Terms of Use</Link> and{" "}
            <Link href="/privacy" className="text-lavender-dark underline">Privacy Policy</Link>.
          </p>
        </article>
      </div>
    </main>
  );
}
