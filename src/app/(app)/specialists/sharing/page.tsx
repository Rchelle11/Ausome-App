import Link from "next/link";
import { getSession, requireChild } from "@/lib/session";
import { NOTE_TYPES, recordLabel } from "@/lib/specialists/text";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Alert, Badge, EmptyState, Help } from "@/components/ui";
import { SpecialistShell } from "../_ui";
import { ShareActions, ShareForm } from "../_client";

export const metadata = { title: "Record sharing" };

export default async function Sharing({ searchParams }: { searchParams: Promise<{ specialist?: string }> }) {
  const { specialist: preselect } = await searchParams;
  const { supabase, profile } = await getSession();
  const { child, isOwner } = await requireChild();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);

  const [{ data: shares }, { data: pros }, { data: logs }, { data: notes }] = await Promise.all([
    supabase.from("child_record_shares").select("id,child_label,records_from,expires_at,status,created_at,revoked_at,last_accessed_at,message,specialist:specialists(id,full_name),perms:shared_record_permissions(record_type)").eq("child_id", child.id).order("created_at", { ascending: false }),
    supabase.from("specialists").select("id,full_name,user_id,status,accepts_record_sharing,category:specialist_categories(name_en,name_fil)").eq("status", "verified").eq("accepts_record_sharing", true).not("user_id", "is", null).order("full_name").limit(500),
    supabase.from("professional_access_logs").select("id,record_type,action,created_at,specialist:specialists(full_name)").eq("child_id", child.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("professional_notes").select("id,note_type,title,body,session_date,goal_status,specialist:specialists(full_name)").eq("child_id", child.id).eq("shared_with_parent", true).order("session_date", { ascending: false }).limit(50),
  ]);
  type Share = { id: string; child_label: string; records_from: string; expires_at: string; status: string; created_at: string; revoked_at: string | null; last_accessed_at: string | null; message: string | null; specialist: { id: string; full_name: string } | null; perms: { record_type: string }[] };
  const list = (shares ?? []) as unknown as Share[];
  const now = Date.now();
  const isActive = (s: Share) => s.status === "active" && Date.parse(s.expires_at) > now;
  const options = ((pros ?? []) as unknown as { id: string; full_name: string; category: { name_en: string; name_fil: string } | null }[])
    .map((p) => ({ id: p.id, label: `${p.full_name}${p.category ? ` — ${fil ? p.category.name_fil : p.category.name_en}` : ""}` }));
  if (preselect) options.sort((a, b) => (a.id === preselect ? -1 : b.id === preselect ? 1 : 0));
  const first = child.name.split(/\s+/)[0] ?? child.name;

  return (
    <SpecialistShell lang={lang} tab="sharing" subtitle={t(`You decide what a professional can see about ${child.name}, and for how long.`, `Ikaw ang magpapasya kung ano ang makikita ng propesyonal tungkol kay ${child.name}, at gaano katagal.`)}>
      <Help className="mb-4" title={t("🔒 How sharing works", "🔒 Paano gumagana ang pag-share")}>
        <ul className="list-disc space-y-1 pl-5">
          <li>{t("Only the record types you tick are shared, from the start date you choose.", "Ang mga record type lang na pinili mo ang maibabahagi, mula sa petsang pinili mo.")}</li>
          <li>{t("Access ends automatically on the end date (up to 12 months). You can revoke it any time.", "Awtomatikong matatapos ang access sa petsang itinakda (hanggang 12 buwan). Puwede mo itong bawiin anumang oras.")}</li>
          <li>{t("Every time the professional opens a record, it's logged below.", "Naitatala sa ibaba ang bawat pagbukas ng propesyonal sa isang record.")}</li>
          <li>{t("They see a nickname and age, never the full name or birthday.", "Nickname at edad lang ang nakikita nila, hindi ang buong pangalan o birthday.")}</li>
        </ul>
      </Help>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="h2 mb-3">{t("Share with a professional", "Mag-share sa propesyonal")}</h2>
          {!isOwner ? <Alert tone="info">{t("Only the parent who created this child's profile can share records.", "Ang magulang lang na gumawa ng profile ng bata ang puwedeng mag-share.")}</Alert>
            : child.is_demo ? <Alert tone="info">{t("Sharing isn't available for the demo child.", "Hindi puwedeng mag-share para sa demo na bata.")}</Alert>
            : options.length ? <ShareForm lang={lang} childId={child.id} childFirstName={first} specialists={options} />
            : <EmptyState icon="🤝" title={t("No professionals accept shared records yet", "Wala pang propesyonal na tumatanggap ng shared records")} hint={t("Professionals who use the LittleSteps portal will appear here once verified.", "Lalabas dito ang mga propesyonal na gumagamit ng LittleSteps portal kapag beripikado na.")} action={<Link href="/specialists/search" className="btn-secondary">{t("Browse directory", "Tingnan ang direktoryo")}</Link>} />}
        </section>

        <section className="card">
          <h2 className="h2 mb-3">{t("Current and past shares", "Mga kasalukuyan at nakaraang share")}</h2>
          {list.length ? (
            <ul className="space-y-3">
              {list.map((s) => (
                <li key={s.id} className="rounded-2xl border border-line p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><p className="font-medium">{s.specialist?.full_name ?? t("Professional", "Propesyonal")}</p>
                      <p className="text-xs text-muted">{t("Records from", "Mga record mula")} {formatDate(s.records_from)} · {isActive(s) ? t("ends", "matatapos") : t("ended", "natapos")} {formatDate(s.status === "revoked" ? s.revoked_at : s.expires_at)}</p></div>
                    <Badge tone={isActive(s) ? "sage" : "gray"}>{isActive(s) ? t("Active", "Aktibo") : s.status === "revoked" ? t("Revoked", "Binawi") : t("Expired", "Expired")}</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">{s.perms.map((p) => <Badge key={p.record_type} tone="lavender">{recordLabel(p.record_type, lang)}</Badge>)}</div>
                  <p className="mt-2 text-xs text-muted">{s.last_accessed_at ? `${t("Last viewed", "Huling tiningnan")} ${formatDateTime(s.last_accessed_at)}` : t("Not viewed yet", "Hindi pa natitingnan")}</p>
                  {isOwner && <div className="mt-2"><ShareActions lang={lang} id={s.id} active={s.status === "active"} /></div>}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">{t("You haven't shared any records.", "Wala ka pang naibahaging record.")}</p>}
        </section>
      </div>

      {(notes ?? []).length > 0 && (
        <section className="card mt-4">
          <h2 className="h2 mb-1">{t("Notes shared by professionals", "Mga tala mula sa propesyonal")}</h2>
          <p className="mb-3 text-xs text-muted">{t("Written by the professional. Kept separate from your own observations.", "Isinulat ng propesyonal. Hiwalay sa sarili mong obserbasyon.")}</p>
          <ul className="space-y-3">
            {(notes ?? []).map((n) => {
              const sp = n.specialist as unknown as { full_name: string } | null;
              return (
                <li key={n.id} className="rounded-2xl bg-sky/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{n.title}</p><Badge tone="sky">{NOTE_TYPES[n.note_type]?.[lang]}{n.goal_status ? ` · ${n.goal_status}` : ""}</Badge></div>
                  <p className="text-xs text-muted">{sp?.full_name} · {formatDate(n.session_date)}</p>
                  <p className="mt-2 whitespace-pre-line text-sm">{n.body}</p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {isOwner && (
        <section className="card mt-4">
          <h2 className="h2 mb-3">{t("Access log", "Talaan ng access")}</h2>
          {(logs ?? []).length ? (
            <ul className="divide-y divide-line text-sm">
              {(logs ?? []).map((l) => {
                const sp = l.specialist as unknown as { full_name: string } | null;
                const what = l.action === "view" ? t("viewed", "tiningnan") : l.action === "open_document" ? t("opened a referral document", "binuksan ang referral") : l.action.startsWith("note") ? t("updated their notes", "nag-update ng tala") : l.action;
                return <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2"><span><span className="font-medium">{sp?.full_name ?? t("Professional", "Propesyonal")}</span> {what}{l.action === "view" ? ` ${recordLabel(l.record_type, lang)}` : ""}</span><span className="text-xs text-muted">{formatDateTime(l.created_at)}</span></li>;
              })}
            </ul>
          ) : <p className="text-sm text-muted">{t("No access yet.", "Wala pang access.")}</p>}
        </section>
      )}
    </SpecialistShell>
  );
}
