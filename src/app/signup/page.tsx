import Link from "next/link";
import { Mascot } from "@/components/mascots/Mascot";

export const metadata = { title: "Sign up" };

const CHOICES = [
  {
    href: "/signup/parent", mascot: "bunny" as const, title: "I'm a Parent",
    body: "Track your child's development, celebrate little milestones, and discover helpful resources.",
    cta: "Continue as Parent", tint: "from-[#f7f2ff] to-[#fdeef6]", ring: "hover:ring-lavender-light",
  },
  {
    href: "/signup/professional", mascot: "elephant" as const, title: "I'm a Doctor / Specialist",
    body: "Join our professional network, connect with parents, and manage your appointments.",
    cta: "Continue as Professional", tint: "from-[#eef5ff] to-[#f1edff]", ring: "hover:ring-[#93abe3]",
  },
];

export default function SignupChooser() {
  return (
    <div>
      <div className="text-center">
        <h1 className="text-3xl font-bold sm:text-4xl">Welcome to LittleSteps!</h1>
        <p className="mt-2 text-lg text-muted">How would you like to join us?</p>
      </div>
      <ul className="mt-8 grid gap-5 sm:grid-cols-2">
        {CHOICES.map((c, i) => (
          <li key={c.href} className="ls-rise" style={{ animationDelay: `${i * 90}ms` }}>
            <Link href={c.href}
              className={`group flex h-full flex-col items-center rounded-[2rem] bg-gradient-to-br ${c.tint} p-6 text-center shadow-[0_10px_30px_-12px_rgba(110,90,196,.35)] ring-2 ring-transparent transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_40px_-14px_rgba(110,90,196,.45)] ${c.ring} active:scale-[.98] sm:p-8`}>
              <span className="flex h-36 w-36 items-center justify-center rounded-full bg-white/70 transition duration-200 group-hover:scale-105">
                <Mascot kind={c.mascot} mood="wave" size={120} />
              </span>
              <span className="mt-4 text-xl font-bold">{c.title}</span>
              <span className="mt-2 text-sm text-muted">{c.body}</span>
              <span className="btn-primary mt-6 w-full justify-center sm:w-auto sm:px-6">{c.cta} <span aria-hidden className="transition group-hover:translate-x-0.5">→</span></span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-center text-sm">Already have an account? <Link href="/login" className="font-semibold text-lavender-dark hover:underline">Log in</Link></p>
      <p className="mt-2 text-center text-xs text-muted">Professionals never pay to join, list or be verified.</p>
    </div>
  );
}
