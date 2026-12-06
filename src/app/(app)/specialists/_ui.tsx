import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, Globe, MapPin, Video } from "lucide-react";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { Lang } from "@/lib/i18n";
import type { ListingCard } from "@/lib/specialists/data";
import { langName, regionName, ROLE_NOTE } from "@/lib/specialists/text";
import { FavoriteButton } from "./_client";

type Tab = "directory" | "saved" | "appointments" | "sharing" | null;

export function SpecialistShell({ lang, tab, children, title, subtitle }: { lang: Lang; tab: Tab; children: ReactNode; title?: string; subtitle?: string }) {
  const fil = lang === "fil";
  const tabs: { key: Exclude<Tab, null>; href: string; label: string }[] = [
    { key: "directory", href: "/specialists", label: fil ? "Direktoryo" : "Directory" },
    { key: "saved", href: "/specialists/saved", label: fil ? "Naka-save" : "Saved" },
    { key: "appointments", href: "/specialists/appointments", label: fil ? "Appointments" : "Appointments" },
    { key: "sharing", href: "/specialists/sharing", label: fil ? "Pag-share ng record" : "Record sharing" },
  ];
  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-5 rounded-[var(--radius-card)] bg-gradient-to-br from-sky via-white to-lavender-soft p-5 shadow-[var(--shadow-soft)]">
        <h1 className="h1">🩺 {title ?? (fil ? "Maghanap ng Espesyalista" : "Find a Specialist")}</h1>
        <p className="mt-1 text-sm text-muted">{subtitle ?? (fil ? "Ang tamang suporta ay nagsisimula sa tamang propesyonal." : "The right support starts with the right professional.")}</p>
        <nav className="-mx-1 mt-4 flex gap-1 overflow-x-auto px-1 pb-1" aria-label={fil ? "Maghanap ng Espesyalista" : "Find a Specialist"}>
          {tabs.map((x) => (
            <Link key={x.key} href={x.href} aria-current={tab === x.key ? "page" : undefined}
              className={cn("min-h-11 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-medium transition", tab === x.key ? "bg-lavender-strong text-white shadow-sm" : "bg-white/80 text-ink hover:bg-white")}>
              {x.label}
            </Link>
          ))}
        </nav>
      </header>
      {children}
    </div>
  );
}

export function Avatar({ url, name, size = "h-14 w-14" }: { url: string | null; name: string; size?: string }) {
  const initials = name.replace(/^\[Sample\]\s*/, "").split(/\s+/).filter((w) => /^[A-Z]/i.test(w) && !/^(dr|mr|ms|mrs)\.?$/i.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" className={cn(size, "shrink-0 rounded-2xl object-cover")} />
    : <span aria-hidden className={cn(size, "flex shrink-0 items-center justify-center rounded-2xl bg-lavender-soft text-lg font-bold text-lavender-dark")}>{initials || "•"}</span>;
}

export function SpecialistCard({ s, lang }: { s: ListingCard; lang: Lang }) {
  const fil = lang === "fil";
  const role = s.category?.autism_role;
  return (
    <article className="card-interactive group relative flex gap-3 p-4">
      <Avatar url={s.photo_url} name={s.full_name} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold leading-snug">
              <Link href={`/specialists/${s.id}`} className="after:absolute after:inset-0 after:rounded-[var(--radius-card)] focus-visible:outline-none">
                {s.full_name}{s.credentials_suffix ? `, ${s.credentials_suffix}` : ""}
              </Link>
            </h3>
            <p className="text-sm text-muted">{s.category?.emoji} {fil ? s.category?.name_fil : s.category?.name_en}</p>
          </div>
          <div className="relative z-10"><FavoriteButton id={s.id} saved={s.saved} lang={lang} compact /></div>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {s.is_seed && <Badge tone="amber">{fil ? "Sample lang" : "Sample listing"}</Badge>}
          <Badge tone="sage">✓ {fil ? "Beripikadong licence" : "Licence verified"}</Badge>
          {s.services.includes("autism_assessment") && <Badge tone="lavender">{fil ? "Autism assessment" : "Autism assessment"}</Badge>}
          {s.offers_online && <Badge tone="sky"><Video className="mr-1 inline h-3 w-3" aria-hidden />Online</Badge>}
          {s.accepts_app_requests && <Badge tone="pink">{fil ? "Request sa app" : "Requests in app"}</Badge>}
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {(s.city || s.region) && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden />{[s.city, regionName(s.region)].filter(Boolean).join(", ")}{s.distance_km != null && ` · ${s.distance_km} km`}</span>}
          {s.languages.length > 0 && <span className="inline-flex items-center gap-1"><Globe className="h-3.5 w-3.5" aria-hidden />{s.languages.map(langName).join(", ")}</span>}
        </p>
        {role && (role === "therapy" || role === "education") && <p className="mt-1.5 text-xs text-muted">{ROLE_NOTE[role][lang]}</p>}
      </div>
      <ChevronRight aria-hidden className="mt-1 h-5 w-5 shrink-0 self-center text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-lavender-dark" />
    </article>
  );
}

export function NoListings({ lang, filtered }: { lang: Lang; filtered?: boolean }) {
  const fil = lang === "fil";
  return (
    <div className="card text-center">
      <p className="text-3xl" aria-hidden>🔎</p>
      <h3 className="mt-2 font-semibold">{filtered ? (fil ? "Walang tumugma" : "No matches") : (fil ? "Wala pang beripikadong propesyonal dito" : "No verified professionals listed yet")}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">
        {filtered
          ? (fil ? "Subukang bawasan ang mga filter o maghanap sa kalapit na rehiyon." : "Try fewer filters or a nearby region.")
          : (fil ? "Ipinapakita lang namin ang mga propesyonal na na-verify ang licence. Habang lumalaki ang direktoryo, puwede kang magtanong sa pediatrician mo para sa referral." : "We only show professionals whose licence has been checked. While the directory grows, your pediatrician can give you a referral.")}
      </p>
      {filtered && <Link href="/specialists/search" className="btn-secondary mt-3 inline-flex">{fil ? "I-clear ang mga filter" : "Clear filters"}</Link>}
    </div>
  );
}
