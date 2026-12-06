import { PlusGate } from "@/components/billing/PlusGate";
import Link from "next/link";
import { getSession, getPlan } from "@/lib/session";
import { getCategories, PAGE, searchSpecialists, type SearchParams } from "@/lib/specialists/data";
import { CONCERNS, LANGUAGES, REGIONS } from "@/lib/specialists/text";
import { Alert, Help } from "@/components/ui";
import { NoListings, SpecialistCard, SpecialistShell } from "../_ui";
import { NearMeButton } from "../_client";

export const metadata = { title: "Search specialists" };

const KEYS = ["q", "category", "concern", "region", "city", "online", "inperson", "lang", "available", "lat", "lng"] as const;

export default async function SpecialistSearch({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { profile } = await getSession();
  if (!(await getPlan()).plus) return <PlusGate lang={profile.language} feature={profile.language === "fil" ? "Kasama sa Plus ang Find a Specialist: mga beripikadong propesyonal, kredensyal, clinic, booking at mensahe." : "Find a Specialist is part of Plus: verified professionals, credentials, clinics, booking and messaging."} />;
  const lang = profile.language;
  const fil = lang === "fil";
  const [categories, result] = await Promise.all([getCategories(), searchSpecialists(sp)]);
  const params: Record<string, string> = {};
  for (const k of KEYS) if (sp[k]) params[k] = String(sp[k]);
  const filtered = Object.keys(params).length > 0;
  const pageHref = (p: number) => `/specialists/search?${new URLSearchParams({ ...params, page: String(p) })}`;
  const cat = categories.find((c) => c.slug === sp.category);

  return (
    <SpecialistShell lang={lang} tab="directory">
      <div className="grid gap-5 lg:grid-cols-[17rem_1fr]">
        <form className="card h-fit space-y-3 p-4" aria-label={fil ? "Mga filter" : "Filters"}>
          {params.lat && <><input type="hidden" name="lat" value={params.lat} /><input type="hidden" name="lng" value={params.lng} /></>}
          <div><label className="label" htmlFor="f-q">{fil ? "Maghanap" : "Search"}</label><input id="f-q" name="q" defaultValue={sp.q} className="input" maxLength={80} placeholder={fil ? "Pangalan o clinic" : "Name or clinic"} /></div>
          <div>
            <label className="label" htmlFor="f-cat">{fil ? "Propesyon" : "Profession"}</label>
            <select id="f-cat" name="category" defaultValue={sp.category ?? ""} className="input">
              <option value="">{fil ? "Lahat" : "All"}</option>
              {categories.map((c) => <option key={c.id} value={c.slug}>{c.emoji} {fil ? c.name_fil : c.name_en}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="f-con">{fil ? "Alalahanin" : "Concern"}</label>
            <select id="f-con" name="concern" defaultValue={sp.concern ?? ""} className="input">
              <option value="">{fil ? "Lahat" : "Any"}</option>
              {CONCERNS.map((c) => <option key={c.key} value={c.key}>{c.label[lang]}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="f-reg">{fil ? "Rehiyon" : "Region"}</label>
            <select id="f-reg" name="region" defaultValue={sp.region ?? ""} className="input">
              <option value="">{fil ? "Lahat" : "All"}</option>
              {["Luzon", "Visayas", "Mindanao"].map((g) => <optgroup key={g} label={g}>{REGIONS.filter((r) => r.group === g).map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</optgroup>)}
            </select>
          </div>
          <div><label className="label" htmlFor="f-city">{fil ? "Lungsod / bayan" : "City / municipality"}</label><input id="f-city" name="city" defaultValue={sp.city} className="input" maxLength={80} /></div>
          <div>
            <label className="label" htmlFor="f-lang">{fil ? "Wika" : "Language"}</label>
            <select id="f-lang" name="lang" defaultValue={sp.lang ?? ""} className="input">
              <option value="">{fil ? "Kahit ano" : "Any"}</option>
              {LANGUAGES.filter((l) => l.code !== "other").map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </div>
          <fieldset className="space-y-1.5">
            <legend className="label">{fil ? "Paraan" : "Format"}</legend>
            <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" name="online" value="1" defaultChecked={sp.online === "1"} className="h-4 w-4 accent-[var(--color-lavender-strong)]" />Online</label>
            <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" name="inperson" value="1" defaultChecked={sp.inperson === "1"} className="h-4 w-4 accent-[var(--color-lavender-strong)]" />{fil ? "Personal" : "In person"}</label>
            <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" name="available" value="1" defaultChecked={sp.available === "1"} className="h-4 w-4 accent-[var(--color-lavender-strong)]" />{fil ? "May beripikadong oras" : "Verified clinic hours"}</label>
          </fieldset>
          <div className="flex gap-2"><button className="btn-primary flex-1">{fil ? "Ilapat" : "Apply"}</button>{filtered && <Link href="/specialists/search" className="btn-ghost">{fil ? "I-clear" : "Clear"}</Link>}</div>
        </form>

        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted" aria-live="polite">
              {result.total} {fil ? "propesyonal" : result.total === 1 ? "professional" : "professionals"}{cat ? ` · ${fil ? cat.name_fil : cat.name_en}` : ""}
            </p>
            <NearMeButton lang={lang} params={params} />
          </div>
          {cat && <Help className="mb-3" title={fil ? `Ano ang ginagawa ng ${cat.name_fil}?` : `What does a ${cat.name_en.toLowerCase()} do?`}>{fil ? cat.scope_fil : cat.scope_en}</Help>}
          {params.lat && <p className="mb-3 text-xs text-muted">{fil ? "Inayos ayon sa layo mula sa lokasyon mo. Hindi namin sine-save ang lokasyon mo." : "Sorted by distance from your location. Your location isn't saved."}</p>}
          {result.error && <Alert tone="danger">{result.error}</Alert>}
          {result.cards.length ? (
            <div className="grid gap-3 xl:grid-cols-2">{result.cards.map((s) => <SpecialistCard key={s.id} s={s} lang={lang} />)}</div>
          ) : <NoListings lang={lang} filtered={filtered} />}
          {result.total > PAGE && (
            <nav className="mt-4 flex items-center justify-between" aria-label={fil ? "Mga pahina" : "Pages"}>
              {result.page > 0 ? <Link className="btn-secondary" href={pageHref(result.page - 1)}>← {fil ? "Nakaraan" : "Previous"}</Link> : <span />}
              <span className="text-sm text-muted">{result.page + 1} / {Math.ceil(result.total / PAGE)}</span>
              {(result.page + 1) * PAGE < result.total ? <Link className="btn-secondary" href={pageHref(result.page + 1)}>{fil ? "Susunod" : "Next"} →</Link> : <span />}
            </nav>
          )}
        </div>
      </div>
    </SpecialistShell>
  );
}
