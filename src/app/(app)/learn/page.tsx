import Link from "next/link";
import { BookOpen, Search } from "lucide-react";
import { getSession } from "@/lib/session";
import { humanize } from "@/lib/utils";
import { PageHeader } from "@/components/ui/server";
import { Badge, EmptyState } from "@/components/ui";

export const metadata = { title: "Parent education" };

export default async function LearnPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const { q = "", category = "" } = await searchParams;
  const { supabase } = await getSession();
  let query = supabase.from("educational_content").select("slug,title,summary,category,content_type,review_status,reviewer_name,version")
    .eq("status", "published").order("title");
  if (category) query = query.eq("category", category);
  const terms = q.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2);
  if (terms.length) query = query.textSearch("search", terms.join(" & "), { config: "english" });
  const [{ data }, { data: cats }] = await Promise.all([
    query,
    supabase.from("educational_content").select("category").eq("status", "published"),
  ]);
  const categories = [...new Set((cats ?? []).map((c) => c.category as string))].sort();
  const items = data ?? [];
  return (
    <div>
      <PageHeader title="Parent education" emoji="📚" subtitle="Plain-language articles and CalmSteps guides. Each item shows its sources and professional-review status." />
      <form className="mb-4 flex flex-col gap-2 sm:flex-row" action="/learn">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={q} className="input pl-9" placeholder="Search topics, e.g. sleep, picky eating, meltdowns" aria-label="Search articles" />
        </div>
        <select name="category" defaultValue={category} className="input sm:w-52" aria-label="Category">
          <option value="">All topics</option>
          {categories.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}
        </select>
        <button className="btn-primary">Search</button>
      </form>
      {items.length === 0 ? <EmptyState icon={<BookOpen className="h-8 w-8" />} title="No articles found" hint={q || category ? "Try another search or topic." : "Content is added by the LittleSteps team in the admin panel."} /> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((a) => (
            <li key={a.slug}>
              <Link href={a.content_type === "calm_guide" ? `/calmsteps/guides/${a.slug}` : `/learn/${a.slug}`} className="card block h-full transition hover:-translate-y-0.5">
                <div className="mb-1 flex flex-wrap gap-1">
                  <Badge tone={a.content_type === "calm_guide" ? "pink" : "sky"}>{a.content_type === "calm_guide" ? "CalmSteps guide" : humanize(a.category)}</Badge>
                  {a.review_status === "approved" ? <Badge tone="sage">Professionally reviewed</Badge> : <Badge tone="gray">Awaiting review</Badge>}
                </div>
                <h2 className="font-semibold">{a.title}</h2>
                {a.summary && <p className="mt-1 text-sm text-muted">{a.summary}</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
