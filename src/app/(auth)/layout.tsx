import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(circle_at_top_left,#f7dde6_0,transparent_45%),radial-gradient(circle_at_bottom_right,#dceadf_0,transparent_45%)] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-3xl bg-lavender text-2xl text-white shadow-lg" aria-hidden>👣</div>
          <p className="text-2xl font-bold">Little<span className="text-lavender">Steps</span></p>
          <p className="mt-1 text-sm text-muted">Understanding your child, one little step at a time.</p>
        </div>
        <div className="card p-6 sm:p-8">{children}</div>
        <p className="mt-6 text-center text-xs text-muted">LittleSteps supports observation and learning. It does not diagnose, prescribe therapy or replace your pediatrician.</p>
      </div>
    </main>
  );
}
