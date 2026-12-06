import { PlusGate } from "@/components/billing/PlusGate";
import Link from "next/link";
import { getSession, getPlan } from "@/lib/session";
import { loadCards } from "@/lib/specialists/data";
import { EmptyState } from "@/components/ui";
import { SpecialistCard, SpecialistShell } from "../_ui";
import { FavoriteNote } from "../_client";

export const metadata = { title: "Saved specialists" };

export default async function SavedSpecialists() {
  const { supabase, profile, user } = await getSession();
  if (!(await getPlan()).plus) return <PlusGate lang={profile.language} feature={profile.language === "fil" ? "Kasama sa Plus ang Find a Specialist: mga beripikadong propesyonal, kredensyal, clinic, booking at mensahe." : "Find a Specialist is part of Plus: verified professionals, credentials, clinics, booking and messaging."} />;
  const lang = profile.language;
  const fil = lang === "fil";
  const { data } = await supabase.from("specialist_favorites").select("specialist_id,note,created_at").eq("user_id", user.id).order("created_at", { ascending: false });
  const favs = data ?? [];
  const cards = await loadCards(favs.map((f) => f.specialist_id));
  const notes = new Map(favs.map((f) => [f.specialist_id, f.note as string | null]));
  const hidden = favs.length - cards.length;
  return (
    <SpecialistShell lang={lang} tab="saved">
      {cards.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {cards.map((s) => <div key={s.id}><SpecialistCard s={s} lang={lang} /><FavoriteNote id={s.id} note={notes.get(s.id) ?? null} lang={lang} /></div>)}
        </div>
      ) : (
        <EmptyState icon="🔖" title={fil ? "Wala ka pang naka-save" : "No saved specialists yet"}
          hint={fil ? "I-tap ang bookmark sa isang profile para i-save ito rito." : "Tap the bookmark on a profile to keep it here."}
          action={<Link href="/specialists/search" className="btn-primary">{fil ? "Maghanap" : "Browse the directory"}</Link>} />
      )}
      {hidden > 0 && <p className="mt-4 text-xs text-muted">{fil ? `${hidden} naka-save na listing ang hindi available ngayon (hal. kailangang i-renew ang licence).` : `${hidden} saved listing(s) aren't available right now (for example, a licence needs renewing).`}</p>}
    </SpecialistShell>
  );
}
