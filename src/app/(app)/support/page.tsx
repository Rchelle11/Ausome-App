import Link from "next/link";
import { getSession } from "@/lib/session";
import { PageHeader } from "@/components/ui/server";
import { Badge, EmptyState } from "@/components/ui";
import { SUPPORT_LABEL, SUPPORT_STATUS, type SupportCategory } from "@/lib/platform/text";
import { formatDateTime } from "@/lib/utils";
import { SupportForm } from "./SupportForm";

export const metadata = { title: "Help & support" };

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { supabase, profile, user } = await getSession();
  const { topic } = await searchParams;
  const lang = profile.language;
  const t = (en: string, f: string) => (lang === "fil" ? f : en);
  const { data } = await supabase.from("support_requests").select("id,category,subject,body,status,admin_reply,replied_at,created_at")
    .eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
  const rows = data ?? [];
  const initialCategory = topic && topic in SUPPORT_LABEL ? (topic as SupportCategory) : "other";

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t("Help & support", "Tulong at suporta")} emoji="🛟"
        subtitle={t("Send a question to the LittleSteps team. A real person reads every request.", "Magpadala ng tanong sa LittleSteps team. Isang tao ang nagbabasa ng bawat request.")} />

      <div className="rounded-2xl bg-pink/40 p-4 text-sm">
        <strong>{t("In an emergency", "Sa emergency")}:</strong>{" "}
        {t("If your child or anyone is in danger right now, call 911 or go to the nearest hospital. Support requests are not monitored around the clock.",
          "Kung nasa panganib ngayon ang anak mo o sinuman, tumawag sa 911 o pumunta sa pinakamalapit na ospital. Hindi binabantayan buong araw ang mga support request.")}
        {" "}<Link href="/help-now" className="link">{t("Help in a hard moment", "Tulong sa mahirap na sandali")} →</Link>
      </div>

      <section className="card">
        <h2 className="h2 mb-3">{t("New request", "Bagong request")}</h2>
        <SupportForm lang={lang} initialCategory={initialCategory} />
      </section>

      <section className="card">
        <h2 className="h2 mb-1">{t("Your data", "Ang iyong data")}</h2>
        <p className="mb-3 text-sm text-muted">{t("Download a copy of everything you've saved, or delete your account, from Settings.", "I-download ang kopya ng lahat ng na-save mo, o burahin ang account mo, sa Settings.")}</p>
        <Link href="/settings#privacy" className="btn-secondary">{t("Privacy and data", "Privacy at data")}</Link>
      </section>

      <section className="space-y-3">
        <h2 className="h2">{t("Your requests", "Mga request mo")}</h2>
        {rows.length === 0 ? <EmptyState title={t("No requests yet", "Wala pang request")} /> : rows.map((r) => {
          const st = SUPPORT_STATUS[r.status] ?? SUPPORT_STATUS.open;
          const cat = SUPPORT_LABEL[r.category as SupportCategory];
          return (
            <article key={r.id} className="card space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={st.tone}>{st[lang]}</Badge>
                <span className="text-xs text-muted">{cat?.[lang] ?? r.category} · {formatDateTime(r.created_at)}</span>
              </div>
              <h3 className="font-semibold">{r.subject}</h3>
              <p className="whitespace-pre-wrap text-sm">{r.body}</p>
              {r.admin_reply && (
                <div className="rounded-xl bg-lavender-soft p-3 text-sm">
                  <div className="mb-1 text-xs font-semibold text-lavender-dark">{t("Reply from LittleSteps", "Sagot mula sa LittleSteps")}{r.replied_at ? ` · ${formatDateTime(r.replied_at)}` : ""}</div>
                  <p className="whitespace-pre-wrap">{r.admin_reply}</p>
                </div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
