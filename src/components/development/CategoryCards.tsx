import Link from "next/link";

/**
 * Playful overview of the eight development areas. It only counts what the parent
 * recorded; it is not a score, screening or standardised assessment.
 */
export const DEV_CATEGORIES = [
  { value: "communication", label: "Communication", hint: "Sounds, words, gestures and signs", emoji: "🗣️", tone: "from-lavender-soft" },
  { value: "social", label: "Social Interaction", hint: "Sharing attention, turn-taking, connecting", emoji: "🤝", tone: "from-pink" },
  { value: "sensory", label: "Sensory", hint: "What feels good, what feels too much", emoji: "✨", tone: "from-sky" },
  { value: "cognitive", label: "Cognitive", hint: "Noticing, remembering, solving little puzzles", emoji: "🧩", tone: "from-sage" },
  { value: "motor", label: "Motor Skills", hint: "Big movements and small hand skills", emoji: "🏃", tone: "from-cream" },
  { value: "play", label: "Play and Learning", hint: "How your child explores and plays", emoji: "🧸", tone: "from-pink" },
  { value: "daily_living", label: "Daily Living", hint: "Eating, dressing, washing, routines", emoji: "👕", tone: "from-sky" },
  { value: "emotional", label: "Emotional Regulation", hint: "Feelings, calming and coping", emoji: "💗", tone: "from-lavender-soft" },
] as const;

export const DEV_STATES = [
  { value: "not_yet", label: "Not Yet Observed", color: "#E4DEF7" },
  { value: "emerging", label: "Emerging", color: "#FFD9A8" },
  { value: "with_support", label: "With Support", color: "#B9D4FB" },
  { value: "independent", label: "Independent", color: "#A6E0BA" },
] as const;

type Milestone = Record<string, unknown>;

export function StateLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Status colours">
      {DEV_STATES.map((s) => <li key={s.value} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} aria-hidden />{s.label}</li>)}
    </ul>
  );
}

export function CategoryCards({ milestones, observations, href = "/milestones" }: {
  milestones: Milestone[]; observations: Record<string, number>; href?: string;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {DEV_CATEGORIES.map((c, i) => {
        const items = milestones.filter((m) => m.category === c.value);
        const counts = DEV_STATES.map((s) => ({ ...s, n: items.filter((m) => m.status === s.value).length }));
        const obs = observations[c.value] ?? 0;
        const summary = items.length ? counts.filter((s) => s.n).map((s) => `${s.n} ${s.label.toLowerCase()}`).join(", ") : "No skills added yet";
        return (
          <Link key={c.value} href={href} style={{ animationDelay: `${i * 40}ms` }}
            className={`card-interactive ls-rise flex flex-col gap-3 bg-gradient-to-br ${c.tone} to-white p-4`}>
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-2xl shadow-[var(--shadow-soft)]" aria-hidden>{c.emoji}</span>
              <span className="min-w-0">
                <span className="block font-extrabold leading-tight">{c.label}</span>
                <span className="mt-0.5 block text-xs text-muted">{c.hint}</span>
              </span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-white" role="img" aria-label={`${c.label}: ${summary}`}>
              {items.length > 0 && counts.map((s) => s.n > 0 && <span key={s.value} className="ls-grow h-full" style={{ width: `${(s.n / items.length) * 100}%`, background: s.color }} />)}
            </div>
            <p className="flex justify-between text-xs text-muted">
              <span>{items.length} {items.length === 1 ? "skill" : "skills"}</span>
              <span className="font-semibold text-ink">{obs} {obs === 1 ? "observation" : "observations"}</span>
            </p>
          </Link>
        );
      })}
    </div>
  );
}
