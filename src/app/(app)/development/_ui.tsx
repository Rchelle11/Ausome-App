import Link from "next/link";
import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { formatDate } from "@/lib/utils";
import type { Resource } from "@/lib/development/data";
import { NOT_DIAGNOSIS } from "@/lib/development/text";

export function GuideShell({ lang, title, subtitle, emoji = "🌱", back, children }: { lang: Lang; title: string; subtitle?: string; emoji?: string; back?: { href: string; label: string }; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-4xl">
      {back && <Link href={back.href} className="link mb-3 inline-block text-sm">← {back.label}</Link>}
      <header className="mb-5 rounded-[var(--radius-card)] bg-gradient-to-br from-sage via-white to-lavender-soft p-5 shadow-[var(--shadow-soft)]">
        <h1 className="h1"><span aria-hidden className="mr-2">{emoji}</span>{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>}
      </header>
      {children}
      <p className="mt-8 border-t border-line pt-4 text-xs text-muted">{NOT_DIAGNOSIS[lang]}</p>
    </div>
  );
}

export function ReviewLabel({ lang, status, name, credentials, date }: { lang: Lang; status: string; name: string | null; credentials: string | null; date: string | null }) {
  const fil = lang === "fil";
  if (status === "approved" && name) {
    return <p className="text-xs text-muted">✓ {fil ? "Sinuri ni" : "Reviewed by"} {name}{credentials ? `, ${credentials}` : ""}{date ? ` · ${formatDate(date)}` : ""}</p>;
  }
  return <p className="text-xs text-amber-800">{fil ? "Naghihintay ng pagsusuri ng propesyonal. Batay sa mga nakalistang source." : "Awaiting professional review. Based on the sources listed."}</p>;
}

export function Sources({ lang, items }: { lang: Lang; items: Resource[] }) {
  if (!items.length) return null;
  return (
    <section className="mt-6" aria-labelledby="src-h">
      <h2 id="src-h" className="text-sm font-semibold">{lang === "fil" ? "Mga source" : "Sources"}</h2>
      <ul className="mt-2 space-y-2 text-xs text-muted">
        {items.map((r) => (
          <li key={r.key}>
            <span className="font-medium text-ink">{r.title}</span> — {r.publisher}{r.year ? ` (${r.year})` : ""}.{r.citation ? ` ${r.citation}` : ""}
            {r.url && <a href={r.url} target="_blank" rel="noopener noreferrer" className="link ml-1 inline-flex items-center gap-0.5">{lang === "fil" ? "Buksan" : "Open"}<ExternalLink className="h-3 w-3" aria-hidden /></a>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export const List = ({ items, tone = "bg-white" }: { items: unknown; tone?: string }) =>
  Array.isArray(items) && items.length ? (
    <ul className={`space-y-2 rounded-2xl ${tone} p-4 text-sm`}>{(items as string[]).map((x, i) => <li key={i} className="flex gap-2"><span aria-hidden className="text-lavender-dark">•</span><span>{x}</span></li>)}</ul>
  ) : null;
