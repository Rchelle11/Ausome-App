import { PlusGate } from "@/components/billing/PlusGate";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canEdit, getChildren, getSession, getPlan } from "@/lib/session";
import { Alert } from "@/components/ui";
import { SpecialistShell } from "../../_ui";
import { BookingWizard } from "./BookingWizard";

export const metadata = { title: "Book an appointment" };

export default async function BookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, profile, user } = await getSession();
  if (!(await getPlan()).plus) return <PlusGate lang={profile.language} feature={profile.language === "fil" ? "Kasama sa Plus ang Find a Specialist: mga beripikadong propesyonal, kredensyal, clinic, booking at mensahe." : "Find a Specialist is part of Plus: verified professionals, credentials, clinics, booking and messaging."} />;
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const [{ data: sp }, { data: open }] = await Promise.all([
    supabase.from("specialists").select("id,full_name,status,user_id,is_seed,offers_in_person,offers_online,category:specialist_categories(emoji,name_en,name_fil)").eq("id", id).maybeSingle(),
    supabase.rpc("booking_open", { p_specialist: id }),
  ]);
  if (!sp || sp.status !== "verified" || sp.user_id === user.id) notFound();

  const { children } = await getChildren();
  const editable = (await Promise.all(children.map(async (c) => ((await canEdit(c, "therapy")) ? c : null)))).filter((c) => c !== null);
  const [{ data: settings }, { data: services }, { data: hours }, { data: clinics }, { data: docs }] = await Promise.all([
    supabase.from("specialist_booking_settings").select("slot_minutes,fee_in_person,fee_online,cancellation_policy,online_instructions,max_days_ahead").eq("specialist_id", id).maybeSingle(),
    supabase.from("specialist_services").select("service").eq("specialist_id", id),
    supabase.from("specialist_availability").select("mode").eq("specialist_id", id),
    supabase.from("specialist_clinics").select("id,name").eq("specialist_id", id),
    editable.length ? supabase.from("uploaded_documents").select("id,file_name,child_id").in("child_id", editable.map((c) => c.id)).order("created_at", { ascending: false }).limit(200) : Promise.resolve({ data: [] }),
  ]);
  const modes = [...new Set((hours ?? []).map((h) => h.mode as "in_person" | "online"))];
  const cat = sp.category as unknown as { emoji: string; name_en: string; name_fil: string } | null;

  return (
    <SpecialistShell lang={lang} tab="directory" title={t("Book an appointment", "Mag-book ng appointment")} subtitle={`${sp.full_name}${cat ? ` · ${cat.emoji} ${fil ? cat.name_fil : cat.name_en}` : ""}`}>
      <Link href={`/specialists/${id}`} className="link mb-3 inline-block text-sm">← {t("Back to profile", "Bumalik sa profile")}</Link>
      {sp.is_seed && <Alert tone="warn">{t("This is a sample listing for testing. Bookings won't reach a real professional.", "Sample listing ito para sa pagsubok. Hindi aabot sa totoong propesyonal ang booking.")}</Alert>}
      {!open || !settings ? (
        <div className="card mt-3">
          <p>{t("This professional doesn't offer online booking yet.", "Wala pang online booking ang propesyonal na ito.")}</p>
          <Link href={`/specialists/${id}/request`} className="btn-primary mt-3">{t("Send a request instead", "Magpadala na lang ng request")}</Link>
        </div>
      ) : editable.length === 0 ? (
        <div className="card mt-3"><p>{t("Add a child profile first, or ask the parent for edit access to therapy records.", "Magdagdag muna ng profile ng bata, o humingi ng edit access sa therapy records.")}</p>
          <Link href="/children/new" className="btn-primary mt-3">{t("Add a child", "Magdagdag ng bata")}</Link></div>
      ) : (
        <BookingWizard lang={lang} specialistId={id} specialistName={sp.full_name}
          kids={editable.map((c) => ({ id: c.id, name: c.name }))}
          services={[...new Set((services ?? []).map((s) => s.service as string))]}
          modes={modes.length ? modes : (sp.offers_online ? ["online"] : ["in_person"])}
          clinics={(clinics ?? []).map((c) => ({ id: c.id, name: c.name }))}
          docs={(docs ?? []).map((d) => ({ id: d.id, name: d.file_name, childId: d.child_id }))}
          settings={{ slotMinutes: settings.slot_minutes, feeInPerson: settings.fee_in_person, feeOnline: settings.fee_online, policy: settings.cancellation_policy, maxDays: settings.max_days_ahead }} />
      )}
    </SpecialistShell>
  );
}
