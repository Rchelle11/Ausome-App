import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { formatDate } from "@/lib/utils";
import { Alert, Badge, Help } from "@/components/ui";
import { NoteEditor, NoteItem, RecordViewer, type Note } from "./Viewer";

export const metadata = { title: "Shared records" };

export default async function SharedRecords({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, profile, user } = await getSession();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const { data: share } = await supabase.from("child_record_shares")
    .select("id,child_label,records_from,expires_at,status,message,specialist:specialists(user_id),perms:shared_record_permissions(record_type)").eq("id", id).maybeSingle();
  const sp = share?.specialist as unknown as { user_id: string } | null;
  if (!share || sp?.user_id !== user.id) notFound();
  const active = share.status === "active" && Date.parse(share.expires_at) > Date.now();
  const { data: notes } = await supabase.from("professional_notes").select("id,note_type,title,body,session_date,goal_status,shared_with_parent").eq("share_id", id).order("session_date", { ascending: false });
  const goals = (notes ?? []).filter((n) => n.note_type === "therapy_goal");

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/pro?tab=shares" className="link mb-3 inline-block text-sm">← {t("Shared records", "Shared records")}</Link>
      <header className="mb-4 rounded-[var(--radius-card)] bg-gradient-to-br from-sky via-white to-lavender-soft p-5 shadow-[var(--shadow-soft)]">
        <h1 className="h1">{share.child_label}</h1>
        <p className="mt-1 text-sm text-muted">{t("Records from", "Mga record mula")} {formatDate(share.records_from)} · {t("access until", "access hanggang")} {formatDate(share.expires_at)}</p>
        {share.message && <p className="mt-2 text-sm">“{share.message}”</p>}
      </header>
      {!active ? <Alert tone="warn">{t("This share has ended or was revoked.", "Natapos o binawi na ang share na ito.")}</Alert> : (
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <section className="card">
            <h2 className="h2 mb-3">{t("Parent observations", "Obserbasyon ng magulang")}</h2>
            <p className="mb-3 text-xs text-muted">{t("Recorded by the family. These are observations, not clinical findings.", "Naitala ng pamilya. Mga obserbasyon ito, hindi clinical findings.")}</p>
            <RecordViewer lang={lang} shareId={id} types={(share.perms as { record_type: string }[]).map((p) => p.record_type)} />
          </section>
          <aside className="space-y-4">
            <section className="card">
              <h2 className="h2 mb-1">{t("Your clinical notes", "Clinical notes mo")}</h2>
              <p className="mb-3 text-xs text-muted">{t("Kept separate from the parent's records. Private unless you choose to share a note.", "Hiwalay sa record ng magulang. Pribado maliban kung piliin mong ibahagi.")}</p>
              <Help title={t("➕ New note, goal or recommendation", "➕ Bagong tala, layunin o rekomendasyon")}><NoteEditor lang={lang} shareId={id} /></Help>
            </section>
            {goals.length > 0 && (
              <section className="card"><h2 className="h2 mb-2">{t("Therapy goals", "Mga layunin sa therapy")}</h2>
                <ul className="space-y-1 text-sm">{goals.map((g) => <li key={g.id} className="flex justify-between gap-2"><span>{g.title}</span><Badge tone={g.goal_status === "achieved" ? "sage" : g.goal_status === "active" ? "lavender" : "gray"}>{g.goal_status}</Badge></li>)}</ul>
              </section>
            )}
          </aside>
        </div>
      )}
      {(notes ?? []).length > 0 && (
        <section className="card mt-4"><h2 className="h2 mb-3">{t("Notes history", "Kasaysayan ng tala")}</h2>
          <div className="space-y-3">{(notes as Note[]).map((n) => active ? <NoteItem key={n.id} lang={lang} shareId={id} note={n} /> : <div key={n.id} className="rounded-2xl border border-line p-3 text-sm"><p className="font-medium">{n.title}</p><p className="whitespace-pre-line">{n.body}</p></div>)}</div>
        </section>
      )}
    </div>
  );
}
