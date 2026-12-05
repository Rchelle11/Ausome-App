"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { AFFIRMATIONS } from "@/lib/encouragement";
import type { Lang } from "@/lib/i18n";

/** Shows one gentle note for the parent; "another" cycles through the list. */
export function AffirmationCard({ lang, startIndex }: { lang: Lang; startIndex: number }) {
  const [i, setI] = useState(startIndex % AFFIRMATIONS.length);
  return (
    <div className="rounded-[var(--radius-card)] bg-gradient-to-br from-pink/70 via-white to-lavender-soft p-6 shadow-[var(--shadow-soft)]">
      <p className="text-xs font-semibold uppercase tracking-wide text-lavender-dark">{lang === "fil" ? "Para sa iyo" : "For you"}</p>
      <p className="mt-2 text-xl font-semibold leading-snug" aria-live="polite">💜 {AFFIRMATIONS[i][lang]}</p>
      <button type="button" onClick={() => setI((i + 1) % AFFIRMATIONS.length)} className="btn-ghost mt-3 -ml-3 text-sm">
        <RefreshCw className="h-4 w-4" />{lang === "fil" ? "Isa pa" : "Another one"}
      </button>
    </div>
  );
}
