import Link from "next/link";
import type { Lang } from "@/lib/i18n";
import type { Summary } from "@/lib/development/summary";
import { DOMAINS, NEXT_STEPS, REGRESSION_ALERT, SAFE_STATEMENT, answerLabel } from "@/lib/development/text";
import { Alert } from "@/components/ui";

/** Renders a saved rule-based summary. Question text is shown in the reader's language when available. */
export function SummaryView({ lang, s, texts, print }: { lang: Lang; s: Summary; texts: Record<string, string>; print?: boolean }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const txt = (key: string, fallback: string) => texts[key] ?? fallback;
  return (
    <div className="space-y-4">
      {s.regression && <Alert tone="danger" title={t("Please check this soon", "Pakisuri ito agad")}>{REGRESSION_ALERT[lang]}</Alert>}
      {s.observe.length > 0 ? <p className="rounded-2xl bg-lavender-soft p-4 text-sm font-medium">{SAFE_STATEMENT[lang]}</p>
        : <p className="rounded-2xl bg-sage p-4 text-sm">{t("You didn't mark anything to discuss. Keep noticing, and come back if anything changes or worries you.", "Wala kang minarkahang pag-uusapan. Patuloy na magmasid, at bumalik kung may magbago o may ikinababahala ka.")}</p>}
      <section className={print ? "" : "card"}>
        <h2 className="h2 mb-2">🌟 {t("Things your child is doing", "Mga ginagawa ng anak mo")}</h2>
        {s.developing.length ? <ul className="space-y-1 text-sm">{s.developing.map((d) => <li key={d.key} className="flex gap-2"><span aria-hidden className="text-green-700">✓</span>{txt(d.key, d.text)}</li>)}</ul>
          : <p className="text-sm text-muted">{t("None recorded in this checklist.", "Walang naitala sa checklist na ito.")}</p>}
      </section>
      <section className={print ? "" : "card"}>
        <h2 className="h2 mb-2">💬 {t("Worth talking about", "Mainam pag-usapan")}</h2>
        {s.observe.length ? (
          <ul className="space-y-2 text-sm">{s.observe.map((o) => (
            <li key={o.key} className="flex flex-wrap justify-between gap-2 rounded-xl bg-cream p-2"><span>{txt(o.key, o.text)}</span><span className="text-xs text-muted">{t("You answered", "Sagot mo")}: {answerLabel(o.answer, lang)}</span></li>
          ))}</ul>
        ) : <p className="text-sm text-muted">{t("Nothing marked.", "Walang minarkahan.")}</p>}
        {s.topics.length > 0 && <p className="mt-3 text-xs text-muted">{t("Areas", "Mga bahagi")}: {s.topics.map((d) => DOMAINS[d]?.[lang] ?? d).join(", ")}</p>}
      </section>
      {s.notes.length > 0 && (
        <section className={print ? "" : "card"}>
          <h2 className="h2 mb-2">✍️ {t("Your examples", "Mga halimbawa mo")}</h2>
          <ul className="space-y-2 text-sm">{s.notes.map((n) => <li key={n.key}><p className="font-medium">{txt(n.key, n.text)}</p><p className="whitespace-pre-line text-muted">{n.note}</p></li>)}</ul>
        </section>
      )}
      <section className={print ? "" : "card"}>
        <h2 className="h2 mb-2">👣 {t("Suggested next steps", "Mga mungkahing susunod na hakbang")}</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          {s.next_steps.map((k) => { const step = NEXT_STEPS[k]; return <li key={k}>{step.label[lang]}{step.href && !print && <> <Link href={step.href} className="link">{t("Open", "Buksan")} →</Link></>}</li>; })}
        </ol>
      </section>
      <p className="text-xs text-muted">{s.answered}/{s.total} {t("questions answered", "tanong ang nasagot")} · {t("organised by fixed rules from your answers — no AI, scores or labels", "inayos ayon sa nakatakdang patakaran mula sa sagot mo — walang AI, score o label")}</p>
    </div>
  );
}
