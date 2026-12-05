import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getSession } from "@/lib/session";
import { formatDate, humanize } from "@/lib/utils";
import { Alert, Badge } from "@/components/ui";

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase } = await getSession();
  const { data: a } = await supabase.from("educational_content").select("*").eq("slug", slug).maybeSingle();
  if (!a) notFound();
  if (a.content_type === "calm_guide") redirect(`/calmsteps/guides/${slug}`);
  const sources = (a.sources ?? []) as { title: string; url: string; publisher: string }[];
  const paragraphs = String(a.body ?? "").split(/\n{2,}/);
  return (
    <article className="mx-auto max-w-3xl space-y-4">
      <Link href="/learn" className="btn-ghost -ml-3"><ArrowLeft className="h-4 w-4" />Parent education</Link>
      <div>
        <Badge tone="sky">{humanize(a.category)}</Badge>
        <h1 className="h1 mt-2">{a.title}</h1>
        {a.summary && <p className="mt-1 text-muted">{a.summary}</p>}
      </div>
      <dl className="card grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-muted">Author</dt><dd>{a.author ?? "—"}</dd></div>
        <div><dt className="text-xs text-muted">Reviewer</dt><dd>{a.review_status === "approved" && a.reviewer_name ? `${a.reviewer_name}${a.reviewer_credentials ? `, ${a.reviewer_credentials}` : ""}` : "Not yet reviewed by a professional"}</dd></div>
        <div><dt className="text-xs text-muted">Last reviewed</dt><dd>{a.last_reviewed ? formatDate(a.last_reviewed) : "—"}</dd></div>
        <div><dt className="text-xs text-muted">Version / status</dt><dd>v{a.version} · {humanize(a.review_status)}</dd></div>
      </dl>
      {a.review_status !== "approved" && <Alert tone="warn">This article is general information drafted from the sources listed below. It has not yet been reviewed by a licensed professional and is not individual advice.</Alert>}
      <div className="card space-y-3 leading-relaxed">{paragraphs.map((p, i) => <p key={i} className="whitespace-pre-wrap">{p}</p>)}</div>
      {sources.length > 0 && (
        <section className="card"><h2 className="mb-2 font-semibold">Sources</h2>
          <ul className="space-y-1 text-sm">{sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-lavender-dark underline">{s.title}<ExternalLink className="h-3 w-3" /></a> — {s.publisher}</li>)}</ul>
        </section>
      )}
      <p className="text-xs text-muted">LittleSteps does not diagnose or replace your pediatrician, developmental pediatrician, or therapists. Talk with them about your child&apos;s specific needs.</p>
    </article>
  );
}
