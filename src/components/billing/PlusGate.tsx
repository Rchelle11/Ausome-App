import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import type { Lang } from "@/lib/i18n";

/** Shown in place of a Plus-only screen. Access itself is enforced by the database. */
export function PlusGate({ lang, feature, children }: { lang: Lang; feature?: string; children?: ReactNode }) {
  const fil = lang === "fil";
  return (
    <section className="mx-auto max-w-xl rounded-[var(--radius-card)] bg-gradient-to-br from-lavender-soft via-white to-pink/70 p-6 text-center shadow-[var(--shadow-soft)] sm:p-8">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white text-lavender-dark shadow-sm" aria-hidden><Sparkles className="h-7 w-7" /></span>
      <h1 className="h1 mt-4">{fil ? "Mas maraming suporta sa LittleSteps Plus." : "Unlock more support with LittleSteps Plus."}</h1>
      {feature && <p className="mt-2 text-sm text-muted">{feature}</p>}
      <Link href="/billing" className="btn-primary mt-5">{fil ? "Mag-upgrade sa Plus" : "Upgrade to Plus"}</Link>
      <p className="mt-3 text-xs text-muted">{fil ? "₱199 kada buwan o ₱1,999 kada taon. Ligtas at hindi nabubura ang records ng mga anak mo." : "₱199 a month or ₱1,999 a year. Your children's records always stay safe."}</p>
      {children && <div className="mt-5 text-left">{children}</div>}
    </section>
  );
}
