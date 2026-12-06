import Link from "next/link";
import type { ReactNode } from "react";
import { Settings } from "lucide-react";
import { getCommunity, hydratePosts, PAGE_SIZE, timeAgo, type RawPost } from "@/lib/community/data";
import { EmptyState } from "@/components/ui";
import { PostCard } from "@/components/community/PostCard";
import { JoinForm } from "@/components/community/Forms";
import { cn } from "@/lib/utils";
import { PlusGate } from "@/components/billing/PlusGate";
import { Mascot } from "@/components/mascots/Mascot";

type Tab = "feed" | "questions" | "groups" | "professionals" | "saved" | "settings" | null;

export async function CommunityShell({ tab, children, action }: { tab: Tab; children: ReactNode; action?: ReactNode }) {
  const { t, suspended, member, fil, hasPlus } = await getCommunity();
  const tabs: { key: Exclude<Tab, null | "settings">; href: string; label: string }[] = [
    { key: "feed", href: "/community", label: t.feed },
    { key: "questions", href: "/community/questions", label: t.questions },
    { key: "groups", href: "/community/groups", label: t.groups },
    { key: "professionals", href: "/community/professionals", label: t.professionals },
    { key: "saved", href: "/community/saved", label: t.saved },
  ];
  return (
    <div className="mx-auto max-w-3xl">
      <header className="ls-rise relative mb-4 overflow-hidden rounded-[2rem] bg-gradient-to-br from-lavender-soft via-white to-pink p-5 shadow-[var(--shadow-soft)] sm:p-6">
        <div className="pointer-events-none absolute -bottom-4 right-14 hidden items-end sm:flex" aria-hidden>
          <Mascot kind="bunny" mood="wave" size={86} />
          <Mascot kind="frog" mood="happy" size={70} className="-ml-4" />
        </div>
        <div className="relative flex items-start justify-between gap-3">
          <div className="sm:pr-40">
            <h1 className="h1 flex items-center gap-2.5"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-xl shadow-[var(--shadow-soft)]" aria-hidden>🤝</span>{t.name}</h1>
            <p className="mt-2 text-sm text-muted">{t.tagline}</p>
          </div>
          <Link href="/community/settings" className={cn("btn-ghost h-10 min-h-0 w-10 px-0", tab === "settings" && "bg-lavender-soft")} aria-label={t.settings}><Settings className="h-5 w-5" /></Link>
        </div>
        {member && (
          <nav className="relative -mx-1 mt-4 flex gap-1 overflow-x-auto px-1 pb-1" aria-label={t.name}>
            {tabs.map((x) => (
              <Link key={x.key} href={x.href} aria-current={tab === x.key ? "page" : undefined}
                className={cn("min-h-10 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition active:scale-95", tab === x.key ? "bg-lavender-strong text-white shadow-sm" : "bg-white/80 text-ink hover:bg-white")}>
                {x.label}
              </Link>
            ))}
          </nav>
        )}
      </header>
      {suspended && (
        <p className="mb-4 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">{fil
          ? `Naka-pause ang pag-post mo${member?.suspended_until ? ` hanggang ${new Date(member.suspended_until).toLocaleDateString("fil-PH")}` : ""} dahil sa paglabag sa alituntunin. Puwede ka pa ring magbasa.`
          : `Your posting is paused${member?.suspended_until ? ` until ${new Date(member.suspended_until).toLocaleDateString("en-PH")}` : ""} because of a guidelines issue. You can still read.`}</p>
      )}
      {action && hasPlus && <div className="mb-4">{action}</div>}
      {hasPlus || tab === "professionals" ? children : (
        <PlusGate lang={fil ? "fil" : "en"} feature={fil ? "Kasama sa Plus ang Parent Circle: magbasa, mag-post, mag-comment, mag-react at sumali sa mga pribadong support group." : "Parent Circle is part of Plus: read, post, comment, react and join private support groups."} />
      )}
    </div>
  );
}

export function NewPostButtons({ fil, t, query = "" }: { fil: boolean; t: { newPost: string; askQuestion: string }; query?: string }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Link href={`/community/new${query}`} className="flex min-h-14 items-center justify-center gap-2 rounded-3xl bg-gradient-to-br from-[#7a66cf] to-[#6553be] px-4 text-sm font-extrabold text-white shadow-[0_8px_18px_-8px_rgb(94_75_181/0.6)] transition hover:-translate-y-0.5 active:scale-[0.98]">💬 {t.newPost}</Link>
      <Link href={`/community/new?type=question${query ? "&" + query.slice(1) : ""}`} className="flex min-h-14 items-center justify-center gap-2 rounded-3xl bg-white px-4 text-sm font-extrabold text-lavender-dark shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:bg-lavender-soft active:scale-[0.98]" aria-label={fil ? "Magtanong sa komunidad" : "Ask the community"}>❓ {t.askQuestion}</Link>
    </div>
  );
}

export function Guidelines({ fil }: { fil: boolean }) {
  const items = fil ? [
    ["💜", "Maging mabait.", "Lahat tayo ay natututo. Walang panghuhusga, pambu-bully, o diskriminasyon."],
    ["🩺", "Karanasan, hindi diagnosis.", "Ibahagi ang nakatulong sa pamilya mo. Huwag i-diagnose ang anak ng iba — mga propesyonal lang na sumuri sa bata ang puwede."],
    ["⚠️", "Walang mapanganib na 'lunas'.", "Bawal ang MMS/chlorine dioxide, chelation, bleach at iba pang hindi ligtas na paggamot, at ang dosis ng gamot. Sa doktor manggaling ang gamot."],
    ["🔒", "Protektahan ang privacy ng bata.", "Huwag ibahagi ang buong pangalan, paaralan, address, o medikal na rekord. Litrato lang ng sarili mong anak, o may pahintulot."],
    ["🎓", "Totoong propesyonal lang.", "Ang badge na 'Beripikado' ay galing lang sa administrator pagkatapos suriin ang lisensya. Bawal magpanggap."],
    ["✉️", "Walang pribadong mensahe.", "Walang direct message sa Parent Circle. Huwag hingin o ibigay ang numero ng telepono."],
    ["🚩", "I-report ang hindi tama.", "Gamitin ang I-report. Hindi malalaman ng iba na ikaw ang nag-report. Puwede mo ring i-block ang isang tao."],
  ] : [
    ["💜", "Be kind.", "We're all learning. No judging, bullying, harassment or discrimination."],
    ["🩺", "Experiences, not diagnoses.", "Share what helped your family. Don't diagnose someone else's child — only professionals who assess a child can."],
    ["⚠️", "No dangerous 'cures'.", "No MMS/chlorine dioxide, chelation, bleach or other unsafe treatments, and no medicine doses. Medicines come from your doctor."],
    ["🔒", "Protect children's privacy.", "Don't share full names, schools, addresses or medical records. Only post photos of your own child, or with permission."],
    ["🎓", "Real professionals only.", "The 'Verified' badge is given only by an administrator after checking a licence. No pretending."],
    ["✉️", "No private messages.", "Parent Circle has no direct messaging. Don't ask for or share phone numbers."],
    ["🚩", "Report what's not right.", "Use Report — it's private. You can also block anyone."],
  ];
  return (
    <ul className="space-y-2">
      {items.map(([e, h, b]) => (
        <li key={h} className="flex gap-3 rounded-2xl bg-white p-3 shadow-[var(--shadow-soft)]">
          <span className="text-2xl" aria-hidden>{e}</span>
          <span><span className="block font-semibold">{h}</span><span className="block text-sm text-muted">{b}</span></span>
        </li>
      ))}
    </ul>
  );
}

export async function JoinScreen() {
  const { fil, profile, t, hasPlus } = await getCommunity();
  if (!hasPlus) {
    return (
      <PlusGate lang={profile.language} feature={fil ? "Kasama sa Plus ang Parent Circle: magbasa, mag-post, mag-comment, mag-react at sumali sa mga pribadong support group." : "Parent Circle is part of Plus: read, post, comment, react and join private support groups."}>
        <details className="rounded-2xl bg-white/80 p-4 text-sm">
          <summary className="cursor-pointer font-medium">{fil ? "Propesyonal ka ba? Sumali para mag-apply ng beripikasyon (libre)" : "Are you a professional? Join to apply for verification (free)"}</summary>
          <p className="mt-2 text-xs text-muted">{fil ? "Libre ang Parent Circle para sa mga beripikadong propesyonal. Makikita mo ang mga post kapag na-verify ka na." : "Parent Circle is free for verified professionals. You'll see posts once you're verified."}</p>
          <div className="mt-3"><JoinForm lang={profile.language} suggestedName="" /></div>
        </details>
      </PlusGate>
    );
  }
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <section className="rounded-[var(--radius-card)] bg-gradient-to-br from-lavender-soft via-white to-pink/70 p-6 text-center shadow-[var(--shadow-soft)]">
        <p className="text-5xl" aria-hidden>🤝</p>
        <h1 className="h1 mt-2">{t.name}</h1>
        <p className="mt-1 text-lg">{t.tagline}</p>
        <p className="mx-auto mt-3 max-w-md text-sm text-muted">{fil
          ? "Isang ligtas na lugar para magtanong, magbahagi ng maliliit na tagumpay, at magdamayan ang mga magulang. Opsyonal ito — gumagana ang LittleSteps kahit hindi ka sumali."
          : "A safe place for parents to ask questions, share little wins and support each other. It's optional — LittleSteps works fully without it."}</p>
      </section>
      <section>
        <h2 className="h2 mb-3">{t.guidelines}</h2>
        <Guidelines fil={fil} />
      </section>
      <section className="card">
        <JoinForm lang={profile.language} suggestedName="" />
        <p className="mt-3 text-xs text-muted">{fil
          ? "Hindi naibabahagi ang mga rekord ng anak mo sa LittleSteps. Ang ipo-post mo lang ang makikita ng ibang miyembro. Puwede kang umalis anumang oras at mabubura ang mga post mo."
          : "Your child's LittleSteps records are never shared. Other members only see what you post. You can leave any time and your posts will be deleted."}</p>
      </section>
    </div>
  );
}

export async function PostList({ rows, page, total, basePath, emptyText, categories }: {
  rows: RawPost[]; page: number; total: number | null; basePath: string; emptyText: string;
  categories?: { id: string; slug: string; name_en: string; name_fil: string; emoji: string }[];
}) {
  const { t, fil, profile, suspended } = await getCommunity();
  const posts = await hydratePosts(rows);
  if (!posts.length) return <EmptyState icon="🌱" title={emptyText} />;
  const hasMore = total !== null ? (page + 1) * PAGE_SIZE < total : rows.length === PAGE_SIZE;
  const sep = basePath.includes("?") ? "&" : "?";
  return (
    <div className="space-y-3">
      {posts.map((p) => <PostCard key={p.id} post={{ ...p, when: timeAgo(p.createdAt, fil) }} lang={profile.language} t={t} categories={categories} canInteract={!suspended} />)}
      <nav className="flex justify-between gap-2 pt-2" aria-label={fil ? "Mga pahina" : "Pages"}>
        {page > 0 ? <Link className="btn-soft" href={`${basePath}${page - 1 > 0 ? `${sep}page=${page - 1}` : ""}`}>← {t.newer}</Link> : <span />}
        {hasMore && <Link className="btn-soft" href={`${basePath}${sep}page=${page + 1}`}>{t.older} →</Link>}
      </nav>
    </div>
  );
}

export const pageFrom = (p?: string) => Math.max(0, Math.min(500, Number.parseInt(p ?? "0", 10) || 0));
