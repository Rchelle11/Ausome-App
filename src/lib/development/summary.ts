// Rule-based organisation of a parent's questionnaire answers.
// It never scores, ranks, estimates likelihood or labels the child: it only
// groups what the parent reported and suggests general next steps.

export type Answer = "consistently" | "sometimes" | "not_yet" | "not_sure" | "not_applicable";
export type Kind = "skill" | "difference" | "regression";
export type Question = { id: string; key: string; domain: string; kind: Kind; text: string };
export type AnswerRow = { question_id: string; answer: Answer; notes: string | null };

export type SummaryItem = { key: string; domain: string; text: string; answer?: Answer };
export type Summary = {
  developing: SummaryItem[];
  observe: SummaryItem[];
  notes: { key: string; text: string; note: string }[];
  topics: string[];
  next_steps: NextStep[];
  regression: boolean;
  answered: number;
  total: number;
  age_months: number;
  age_band: string;
};
export type NextStep = "prompt_assessment" | "talk_pediatrician" | "share_summary" | "find_specialist" | "keep_observing" | "learn_more";

export function ageBand(months: number): string {
  if (months < 6) return "0-6m";
  if (months < 12) return "6-12m";
  if (months < 18) return "12-18m";
  if (months < 24) return "18-24m";
  if (months < 36) return "2-3y";
  if (months < 48) return "3-4y";
  if (months < 60) return "4-5y";
  return "5-6y";
}

/** Which questions apply to a child of this age (in months). */
export const questionsForAge = <T extends { min_age_months: number; max_age_months: number }>(qs: T[], months: number) =>
  qs.filter((q) => months >= q.min_age_months && months < q.max_age_months);

export function buildSummary(questions: Question[], answers: AnswerRow[], ageMonths: number): Summary {
  const byId = new Map(answers.map((a) => [a.question_id, a]));
  const developing: SummaryItem[] = [];
  const observe: SummaryItem[] = [];
  const notes: Summary["notes"] = [];
  let regression = false;
  let answered = 0;

  for (const q of questions) {
    const a = byId.get(q.id);
    if (!a) continue;
    answered += 1;
    const item = { key: q.key, domain: q.domain, text: q.text };
    if (q.kind === "skill") {
      if (a.answer === "consistently") developing.push(item);
      else if (a.answer === "sometimes" || a.answer === "not_yet" || a.answer === "not_sure") observe.push({ ...item, answer: a.answer });
    } else if (q.kind === "difference") {
      if (a.answer === "consistently" || a.answer === "sometimes" || a.answer === "not_sure") observe.push({ ...item, answer: a.answer });
    } else if (q.kind === "regression") {
      if (a.answer === "consistently" || a.answer === "sometimes") { regression = true; observe.unshift({ ...item, answer: a.answer }); }
      else if (a.answer === "not_sure") observe.push({ ...item, answer: a.answer });
    }
    const note = a.notes?.trim();
    if (note) notes.push({ key: q.key, text: q.text, note });
  }

  const topics = [...new Set(observe.map((o) => o.domain))];
  const next_steps: NextStep[] = [];
  if (regression) next_steps.push("prompt_assessment");
  if (observe.length > 0) next_steps.push("talk_pediatrician", "share_summary");
  if (regression || observe.filter((o) => o.answer !== "not_sure").length >= 2) next_steps.push("find_specialist");
  next_steps.push("keep_observing", "learn_more");

  return { developing, observe, notes, topics, next_steps, regression, answered, total: questions.length, age_months: ageMonths, age_band: ageBand(ageMonths) };
}
