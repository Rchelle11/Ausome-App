import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getSession } from "@/lib/session";
import { formatDate } from "@/lib/utils";
import { Alert, Badge } from "@/components/ui";

const SECTIONS: [string, string, string][] = [
  ["observe", "1. What parents may observe", "bg-white"], ["factors", "2. Possible contributing factors", "bg-white"], ["early_signs", "3. Early signs", "bg-white"],
  ["safety", "4. Immediate safety considerations", "bg-red-50"], ["try", "5. What parents can try", "bg-sage"], ["avoid", "6. What to avoid", "bg-pink"],
  ["communication", "7. Communication support", "bg-sky"], ["recovery", "8. Recovery support", "bg-lavender-soft"], ["seek_help", "9. When to seek professional help", "bg-amber-50"],
];

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase } = await getSession();
  const { data: g } = await supabase.from("educational_content").select("*").eq("slug", slug).eq("content_type", "calm_guide").maybeSingle();
  if (!g) notFound();
  const sections = (g.sections ?? {}) as Record<string, string>;
  const sources = (g.sources ?? []) as { title: string; url: string; publisher: string }[];
  return (
    <article className="mx-auto max-w-3xl space-y-4">
      <Link href="/calmsteps?tab=guides" className="btn-ghost -ml-3"><ArrowLeft className="h-4 w-4" />CalmSteps guides</Link>
      <h1 className="h1">{g.title}</h1>
      <p className="text-muted">{g.summary}</p>
      <div className="flex flex-wrap gap-1 text-xs">
        {g.review_status === "approved" ? <Badge tone="sage">Reviewed by {g.reviewer_name}{g.reviewer_credentials ? `, ${g.reviewer_credentials}` : ""} · {formatDate(g.last_reviewed)}</Badge> : <Badge tone="gray">Awaiting professional review</Badge>}
        <Badge tone="cream">Version {g.version}</Badge><Badge tone="cream">Author: {g.author ?? "—"}</Badge>
      </div>
      {g.review_status !== "approved" && <Alert tone="warn">This guide is general information drafted from the sources below and has not yet been reviewed by a licensed professional. It is not individualised advice.</Alert>}
      {SECTIONS.map(([k, title, tone]) => sections[k] && (
        <section key={k} className={`rounded-[var(--radius-card)] p-5 shadow-[var(--shadow-soft)] ${tone}`}><h2 className="mb-1 font-semibold">{title}</h2><p className="whitespace-pre-wrap text-sm leading-relaxed">{sections[k]}</p></section>
      ))}
      <section className="card"><h2 className="mb-2 font-semibold">10. Professional references</h2>
        <ul className="space-y-1 text-sm">{sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-lavender-dark underline">{s.title}<ExternalLink className="h-3 w-3" /></a> — {s.publisher}</li>)}</ul>
      </section>
      <Alert>LittleSteps guidance is non-punitive and child-centred. It never recommends restraint, forced compliance, punishment, or stopping harmless self-regulating movements (stimming).</Alert>
    </article>
  );
}
