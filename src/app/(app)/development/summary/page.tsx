import Link from "next/link";
import { getSession, requireChild } from "@/lib/session";
import { formatDate } from "@/lib/utils";
import { Badge, EmptyState } from "@/components/ui";
import type { Summary } from "@/lib/development/summary";
import { GuideShell } from "../_ui";

export const metadata = { title: "Observation summaries" };

export default async function Summaries() {
  const { supabase, profile } = await getSession();
  const { child } = await requireChild();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const { data } = await supabase.from("observation_summaries").select("id,summary,updated_at,version").eq("child_id", child.id).order("updated_at", { ascending: false });
  return (
    <GuideShell lang={lang} emoji="🗂️" title={t("Observation summaries", "Mga buod ng obserbasyon")} subtitle={child.name} back={{ href: "/development", label: t("Development guide", "Gabay sa development") }}>
      {(data ?? []).length ? (
        <ul className="space-y-3">{(data ?? []).map((r) => { const s = r.summary as Summary; return (
          <li key={r.id}><Link href={`/development/summary/${r.id}`} className="card-interactive flex flex-wrap items-center justify-between gap-2 p-4">
            <span><span className="font-semibold">{formatDate(r.updated_at)}</span><span className="block text-sm text-muted">{t("Age", "Edad")} {Math.floor(s.age_months / 12)}y {s.age_months % 12}m · {s.answered}/{s.total} {t("answered", "nasagot")}</span></span>
            <span className="flex gap-1">{s.regression && <Badge tone="red">{t("Loss of skills noted", "May napansing pagkawala ng kasanayan")}</Badge>}<Badge tone="lavender">{s.observe.length} {t("to discuss", "pag-uusapan")}</Badge></span>
          </Link></li>); })}</ul>
      ) : <EmptyState icon="📝" title={t("No summaries yet", "Wala pang buod")} hint={t("Complete the observation checklist to create one.", "Tapusin ang checklist para makagawa nito.")} action={<Link href="/development/questionnaire" className="btn-primary">{t("Open checklist", "Buksan ang checklist")}</Link>} />}
    </GuideShell>
  );
}
