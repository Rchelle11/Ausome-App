import type { ReactNode } from "react";
import Link from "next/link";

/** Sign-up has its own wider layout: the account chooser shows two cards side by side. */
export default function SignupLayout({ children }: { children: ReactNode }) {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-[radial-gradient(circle_at_top_left,#ece6ff_0,transparent_50%),radial-gradient(circle_at_bottom_right,#e1efff_0,transparent_50%),radial-gradient(circle_at_top_right,#f9e5f0_0,transparent_40%)] px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-4xl">
        <Link href="/" className="mx-auto mb-6 flex w-fit items-center gap-2 font-bold">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-lavender text-lg text-white shadow-md" aria-hidden>👣</span>
          <span className="text-xl">Little<span className="text-lavender">Steps</span></span>
        </Link>
        {children}
        <p className="mx-auto mt-8 max-w-xl text-center text-xs text-muted">LittleSteps supports observation and learning. It does not diagnose, prescribe therapy or replace your pediatrician.</p>
      </div>
    </main>
  );
}
