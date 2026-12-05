import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";
import { getSession } from "@/lib/session";
import { SITUATIONS } from "@/lib/help-now";
import { PageHeader } from "@/components/ui/server";
import { Alert } from "@/components/ui";
import { cn } from "@/lib/utils";

export const metadata = { title: "What to do" };

export default async function HelpNowPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { s } = await searchParams;
  const { profile } = await getSession();
  const lang = profile.language;
  const fil = lang === "fil";
  const current = SITUATIONS.find((x) => x.slug === s);

  const Block = ({ title, items, tone, icon }: { title: string; items: string[]; tone: string; icon: string }) => (
    <section className={cn("rounded-[var(--radius-card)] p-5 shadow-[var(--shadow-soft)]", tone)}>
      <h2 className="mb-2 flex items-center gap-2 text-lg font-bold"><span aria-hidden>{icon}</span>{title}</h2>
      <ul className="space-y-2 text-[15px] leading-relaxed">
        {items.map((t) => <li key={t} className="flex gap-2"><span aria-hidden>•</span><span>{t}</span></li>)}
      </ul>
    </section>
  );

  return (
    <div>
      <PageHeader title={fil ? "Ano ang gagawin?" : "What to do?"} emoji="🧭"
        subtitle={fil
          ? "Piliin kung ano ang nangyayari ngayon. Maiikling hakbang na mahinahon at walang parusa."
          : "Choose what is happening right now. Short, calm, non-punitive steps."} />

      {!current && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {SITUATIONS.map((x) => (
            <Link key={x.slug} href={`/help-now?s=${x.slug}`}
              className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-3xl bg-white p-4 text-center shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:bg-lavender-soft">
              <span className="text-5xl" aria-hidden>{x.emoji}</span>
              <span className="text-sm font-semibold leading-tight">{x.title[lang]}</span>
            </Link>
          ))}
        </div>
      )}

      {current && (
        <article className="mx-auto max-w-3xl space-y-4">
          <Link href="/help-now" className="btn-ghost -ml-3"><ArrowLeft className="h-4 w-4" />{fil ? "Ibang sitwasyon" : "Other situations"}</Link>
          <h2 className="h1"><span className="mr-2" aria-hidden>{current.emoji}</span>{current.title[lang]}</h2>

          {current.urgent && <Alert tone="danger" title={fil ? "Agarang tulong" : "Get help now"}>{current.urgent[lang]}</Alert>}

          <div className="rounded-[var(--radius-card)] bg-lavender p-5 text-white shadow-[var(--shadow-soft)]">
            <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{fil ? "Puwede mong sabihin" : "You can say"}</p>
            <p className="mt-1 text-xl font-semibold">{current.say[lang]}</p>
          </div>

          <Block title={fil ? "Una — ngayon mismo" : "First — right now"} items={current.rightNow[lang]} tone="bg-red-50" icon="🛟" />
          <Block title={fil ? "Gawin ito" : "Do this"} items={current.doThis[lang]} tone="bg-sage" icon="✅" />
          <Block title={fil ? "Iwasan" : "Avoid"} items={current.avoid[lang]} tone="bg-pink" icon="🚫" />
          <Block title={fil ? "Pagkatapos" : "Afterwards"} items={current.after[lang]} tone="bg-sky" icon="💜" />

          <div className="flex flex-wrap gap-2">
            <Link href={`/calmsteps/guides/${current.guide}`} className="btn-soft"><BookOpen className="h-4 w-4" />{fil ? "Buong gabay (CalmSteps)" : "Full CalmSteps guide"}</Link>
            <Link href="/calmsteps?add=behavior" className="btn-ghost">{fil ? "Itala ang nangyari" : "Record what happened"}</Link>
            <Link href="/for-you" className="btn-ghost">{fil ? "Para sa iyo, magulang 💜" : "For you, parent 💜"}</Link>
          </div>
        </article>
      )}

      <p className="mt-8 text-xs text-muted">{fil
        ? "Pangkalahatang gabay ito mula sa mga source sa bawat CalmSteps guide (AAP, National Autistic Society, Raising Children Network) at hindi pa nasusuri ng lisensyadong propesyonal. Hindi ito kapalit ng payo ng iyong doktor o therapist. Kapag may emergency, tumawag sa 911."
        : "General guidance drafted from the sources on each CalmSteps guide (AAP, National Autistic Society, Raising Children Network). Not yet reviewed by a licensed professional, and not a substitute for advice from your doctor or therapist. In an emergency, call 911."}</p>
    </div>
  );
}
