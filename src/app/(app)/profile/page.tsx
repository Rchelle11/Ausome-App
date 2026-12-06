import Link from "next/link";
import { Briefcase, ChevronRight, Shield } from "lucide-react";
import { getChildren, getPlan, getSession, signedUrl } from "@/lib/session";
import { getDict } from "@/lib/i18n";
import { ageFromBirthday } from "@/lib/utils";
import { NAV_GROUPS } from "@/components/shell/nav";
import { Icon } from "@/components/shell/Icon";
import { SignOutButton } from "@/components/shell/SignOutButton";
import { Mascot } from "@/components/mascots/Mascot";

export const metadata = { title: "Profile" };

const TONES = ["bg-lavender-soft", "bg-pink", "bg-sky", "bg-sage", "bg-cream"];

export default async function ProfilePage() {
  const { supabase, profile, appUser, user } = await getSession();
  const d = getDict(profile.language);
  const fil = profile.language === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const [{ children }, { plus }, { data: pro }] = await Promise.all([
    getChildren(), getPlan(), supabase.from("specialists").select("id").eq("user_id", user.id).maybeSingle(),
  ]);
  const photos = await Promise.all(children.map((c) => signedUrl(c.photo_path)));
  const name = profile.display_name || appUser.email;
  const staff = ["admin", "manager", "reviewer", "viewer"].includes(appUser.app_role);

  const tile = (href: string, label: string, icon: React.ReactNode, tone: string) => (
    <Link key={href} href={href} className="card-interactive flex min-h-24 flex-col items-start justify-between gap-2 p-4">
      <span className={`flex h-10 w-10 items-center justify-center rounded-2xl text-lavender-dark ${tone}`}>{icon}</span>
      <span className="text-sm font-bold leading-tight">{label}</span>
    </Link>
  );

  return (
    <div className="space-y-6">
      <section className="hero-purple ls-rise relative overflow-hidden rounded-[2rem] p-6 text-white shadow-[var(--shadow-lift)]">
        <div className="relative flex items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white/25 text-2xl font-extrabold ring-4 ring-white/30">{name[0]?.toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-extrabold">{name}</h1>
            <p className="truncate text-sm text-white/85">{appUser.email}</p>
            <Link href="/billing" className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-lavender-dark">
              {plus ? "⭐ LittleSteps Plus" : t("Free plan · Upgrade", "Free plan · Mag-upgrade")}
            </Link>
          </div>
          <Mascot kind="bunny" mood="wave" size={92} className="hidden shrink-0 sm:block" />
        </div>
      </section>

      <section aria-labelledby="kids">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="kids" className="h2">{d.children}</h2>
          <Link href="/children" className="link text-sm">{t("Manage", "Pamahalaan")}</Link>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-1">
          {children.map((c, i) => (
            <Link key={c.id} href={`/children/${c.id}`} className="card-interactive flex min-w-44 items-center gap-3 p-3">
              {photos[i] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photos[i]!} alt="" className="h-12 w-12 rounded-2xl object-cover" />
              ) : <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pink text-lg font-extrabold text-[#8a3d63]">{c.name[0]}</span>}
              <span className="min-w-0"><span className="block truncate font-bold">{c.name}</span><span className="block text-xs text-muted">{ageFromBirthday(c.birthday).label}</span></span>
            </Link>
          ))}
          <Link href="/children/new" className="flex min-w-36 items-center justify-center rounded-[var(--radius-card)] border-2 border-dashed border-[#e2dbfb] p-3 text-sm font-bold text-lavender-dark hover:bg-white/70">+ {d.addChild}</Link>
        </div>
      </section>

      <section>
        <h2 className="h2 mb-3">{t("Support for you", "Suporta para sa iyo")}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tile("/specialists", d.specialists, <Icon name="UserSearch" className="h-5 w-5" />, "bg-sky")}
          {tile("/assistant", d.assistant, <Icon name="Bot" className="h-5 w-5" />, "bg-lavender-soft")}
          {tile("/help-now", d.helpNow, <Icon name="Compass" className="h-5 w-5" />, "bg-pink")}
          {tile("/messages", d.messages, <Icon name="MessageCircle" className="h-5 w-5" />, "bg-sage")}
        </div>
      </section>

      {NAV_GROUPS.filter((g) => g.key).map((g) => (
        <section key={g.key}>
          <h2 className="h2 mb-3">{d[g.key!]}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {g.items.map((n, i) => tile(n.href, d[n.key], <Icon name={n.icon} className="h-5 w-5" />, TONES[i % TONES.length]))}
          </div>
        </section>
      ))}

      {(pro || staff) && (
        <section className="space-y-2">
          {pro && <Link href="/pro" className="card-interactive flex items-center gap-3 p-4"><Briefcase className="h-5 w-5 text-lavender-dark" /><span className="flex-1 font-bold">{d.proPortal}</span><ChevronRight className="h-5 w-5 text-muted" /></Link>}
          {staff && <Link href="/admin" className="card-interactive flex items-center gap-3 p-4"><Shield className="h-5 w-5 text-lavender-dark" /><span className="flex-1 font-bold">{d.admin}</span><ChevronRight className="h-5 w-5 text-muted" /></Link>}
        </section>
      )}

      <SignOutButton label={d.signOut} />
    </div>
  );
}
