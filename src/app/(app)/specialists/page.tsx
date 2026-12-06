import { PlusGate } from "@/components/billing/PlusGate";
import Link from "next/link";
import { Search } from "lucide-react";
import { getSession, getPlan } from "@/lib/session";
import { getCategories, loadCards } from "@/lib/specialists/data";
import { CONCERNS, REGIONS, ROLE_NOTE } from "@/lib/specialists/text";
import { Badge, Help } from "@/components/ui";
import { ModuleCard } from "@/components/ui/server";
import { NoListings, SpecialistCard, SpecialistShell } from "./_ui";

export const metadata = { title: "Find a Specialist" };

const LIST_SIZE = 12;

export default async function SpecialistsHome({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type: rawType } = await searchParams;
  const { supabase, profile, user } = await getSession();
  if (!(await getPlan()).plus) return <PlusGate lang={profile.language} feature={profile.language === "fil" ? "Kasama sa Plus ang Find a Specialist: mga beripikadong propesyonal, kredensyal, clinic, booking at mensahe." : "Find a Specialist is part of Plus: verified professionals, credentials, clinics, booking and messaging."} />;
  const lang = profile.language;
  const fil = lang === "fil";
  const categories = await getCategories();
  const type = categories.find((c) => c.slug === rawType)?.slug ?? null;
  const [{ data: recent }, { data: mine }] = await Promise.all([
    supabase.rpc("specialist_search", { p_category: type, p_limit: LIST_SIZE }),
    supabase.from("specialists").select("id").eq("user_id", user.id).maybeSingle(),
  ]);
  const rows = (recent ?? []) as { specialist_id: string; total: number }[];
  const total = Number(rows[0]?.total ?? 0);
  const cards = await loadCards(rows.map((r) => r.specialist_id));
  const seeAll = type ? `/specialists/search?category=${type}` : "/specialists/search";

  return (
    <SpecialistShell lang={lang} tab="directory">
      <form action="/specialists/search" className="card mb-5 flex flex-col gap-2 p-3 sm:flex-row" role="search">
        <label htmlFor="sq" className="sr-only">{fil ? "Maghanap" : "Search"}</label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input id="sq" name="q" className="input pl-9" placeholder={fil ? "Pangalan, clinic o training" : "Name, clinic or training"} maxLength={80} />
        </div>
        <label htmlFor="sr" className="sr-only">{fil ? "Rehiyon" : "Region"}</label>
        <select id="sr" name="region" className="input sm:w-56" defaultValue="">
          <option value="">{fil ? "Lahat ng rehiyon" : "All regions"}</option>
          {REGIONS.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
        </select>
        <button className="btn-primary">{fil ? "Maghanap" : "Search"}</button>
      </form>

      <section id="doctors" className="mb-6 scroll-mt-24" aria-labelledby="list-h">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="list-h" className="h2">{fil ? "Mga doctor at propesyonal" : "Doctors and professionals"}</h2>
            <p className="text-sm text-muted">{fil ? "Beripikado ang licence ng lahat ng nakalista. I-tap ang profile para makita ang detalye at mag-book." : "Every listing has a checked licence. Tap a profile to see details and book."}</p>
          </div>
          {total > cards.length && <Link href={seeAll} className="link text-sm">{fil ? `Tingnan lahat (${total})` : `See all (${total})`} →</Link>}
        </div>
        <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1" aria-label={fil ? "Uri ng propesyonal" : "Type of professional"}>
          <Link href="/specialists#doctors" scroll={false} aria-current={!type ? "page" : undefined} className="chip min-h-10 shrink-0 px-4 text-sm">{fil ? "Lahat" : "All"}</Link>
          {categories.map((c) => (
            <Link key={c.id} href={`/specialists?type=${c.slug}#doctors`} scroll={false} aria-current={type === c.slug ? "page" : undefined}
              className="chip min-h-10 shrink-0 whitespace-nowrap px-4 text-sm">{c.emoji} {fil ? c.name_fil : c.name_en}</Link>
          ))}
        </div>
        {cards.length
          ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{cards.map((s) => <SpecialistCard key={s.id} s={s} lang={lang} />)}</div>
          : <NoListings lang={lang} filtered={!!type} />}
      </section>

      <section className="mb-6" aria-labelledby="concern-h">
        <h2 id="concern-h" className="h2 mb-2">{fil ? "Ano ang kailangan ninyo?" : "What do you need help with?"}</h2>
        <div className="flex flex-wrap gap-2">
          {CONCERNS.map((c) => <Link key={c.key} href={`/specialists/search?concern=${c.key}`} className="chip min-h-11 px-4 text-sm">{c.emoji} {c.label[lang]}</Link>)}
        </div>
      </section>

      <Help className="mb-6" title={fil ? "💡 Sino ang puwedeng mag-diagnose ng autism?" : "💡 Who can diagnose autism?"}>
        <p>{fil
          ? "Sa Pilipinas, kadalasang ang developmental pediatrician, child neurologist o child psychiatrist ang nagbibigay ng diagnosis, minsan kasama ang psychologist na gumagawa ng assessment. Ang speech, occupational at behavior therapist pati ang SPED teacher ay mahalaga sa suporta pero hindi sila nagdi-diagnose ng autism."
          : "In the Philippines, an autism diagnosis is usually made by a developmental pediatrician, child neurologist or child psychiatrist, sometimes with a psychologist doing part of the assessment. Speech, occupational and behavior therapists and SPED teachers are key for support, but they don't diagnose autism."}</p>
        <p className="mt-2">{fil ? "Hindi kailangang hintayin ang diagnosis para magsimula ng therapy o suporta." : "You don't have to wait for a diagnosis to start therapy or support."}</p>
      </Help>

      <section className="mb-6" aria-labelledby="cat-h">
        <h2 id="cat-h" className="h2 mb-3">{fil ? "Mga uri ng propesyonal" : "Types of professionals"}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {categories.map((c) => (
            <ModuleCard key={c.id} href={`/specialists/search?category=${c.slug}`} icon={c.emoji}
              tone={c.autism_role === "diagnosis" ? "bg-lavender-soft" : c.autism_role === "assessment" || c.autism_role === "screening" ? "bg-sky" : c.autism_role === "therapy" ? "bg-sage" : "bg-pink"}
              title={fil ? c.name_fil : c.name_en}
              description={`${fil ? c.scope_fil : c.scope_en} ${ROLE_NOTE[c.autism_role][lang]}`}
              badge={c.autism_role === "diagnosis" ? <Badge tone="lavender">{fil ? "Nagdi-diagnose" : "Diagnoses"}</Badge> : undefined} />
          ))}
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <ModuleCard href="/development/prepare" icon="📝" tone="bg-cream" title={fil ? "Paghahanda sa unang konsultasyon" : "Preparing for your first visit"} description={fil ? "Ano ang dadalhin at itatanong" : "What to bring and what to ask"} />
        <ModuleCard href={mine ? "/pro" : "/join"} icon="💼" tone="bg-sky" title={mine ? (fil ? "Professional portal mo" : "Your professional portal") : (fil ? "Propesyonal ka ba?" : "Are you a professional?")}
          description={mine ? (fil ? "Pamahalaan ang listing at mga request" : "Manage your listing and requests") : (fil ? "Gumawa ng listing at ipa-verify ang licence mo" : "Create a listing and get your licence verified")} />
      </div>
      <p className="mt-6 text-xs text-muted">{fil
        ? "Ang “Beripikado” ay nangangahulugang nasuri ng LittleSteps ang licence o pangunahing credential. Hindi ito garantiya ng kalidad ng serbisyo. Kung may problema sa isang listing, mag-email sa support."
        : "“Verified” means LittleSteps checked the licence or primary credential. It is not a guarantee of service quality. If something on a listing looks wrong, please contact support."}</p>
    </SpecialistShell>
  );
}
