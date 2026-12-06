import { PlusGate } from "@/components/billing/PlusGate";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Mail, Phone } from "lucide-react";
import { canEdit, requireChild, getSession, getPlan } from "@/lib/session";
import { Alert } from "@/components/ui";
import { SpecialistShell } from "../../_ui";
import { RequestForm } from "../../_client";

export const metadata = { title: "Request an appointment" };

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, profile, user } = await getSession();
  if (!(await getPlan()).plus) return <PlusGate lang={profile.language} feature={profile.language === "fil" ? "Kasama sa Plus ang Find a Specialist: mga beripikadong propesyonal, kredensyal, clinic, booking at mensahe." : "Find a Specialist is part of Plus: verified professionals, credentials, clinics, booking and messaging."} />;
  const { child } = await requireChild();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const { data: sp } = await supabase.from("specialists")
    .select("id,full_name,status,user_id,accepts_app_requests,contact_phone,contact_email,booking_url,website,booking_notes,is_seed").eq("id", id).maybeSingle();
  if (!sp || sp.status !== "verified" || sp.user_id === user.id) notFound();
  const inApp = sp.accepts_app_requests && !!sp.user_id;
  const allowed = await canEdit(child, "therapy");
  const first = child.name.split(/\s+/)[0] ?? child.name;

  return (
    <SpecialistShell lang={lang} tab="directory" title={inApp ? t("Request an appointment", "Mag-request ng appointment") : t("Contact the clinic", "Kontakin ang clinic")} subtitle={sp.full_name}>
      <Link href={`/specialists/${id}`} className="link mb-3 inline-block text-sm">← {t("Back to profile", "Bumalik sa profile")}</Link>
      {sp.is_seed && <Alert tone="warn">{t("This is a sample listing for testing. Requests won't reach a real professional.", "Sample listing ito para sa pagsubok. Hindi aabot sa totoong propesyonal ang request.")}</Alert>}
      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <div className="card">
          {!allowed ? (
            <Alert tone="warn">{t("You need edit access to this child's therapy records to make a request.", "Kailangan mo ng edit access sa therapy records ng bata para mag-request.")}</Alert>
          ) : (
            <>
              <p className="mb-4 text-sm text-muted">{inApp
                ? t(`For ${child.name}. The professional will reply in the app and confirm a time. This is not a confirmed booking until they confirm.`, `Para kay ${child.name}. Sasagot ang propesyonal sa app at magkukumpirma ng oras. Hindi pa ito booking hangga't hindi nila kinukumpirma.`)
                : t("This professional books through their clinic. Contact them using the details on the right, then save the request here so you can track it and add the date once confirmed.", "Sa clinic nagbo-book ang propesyonal na ito. Kontakin sila gamit ang detalye sa kanan, tapos i-save ang request dito para masubaybayan at maidagdag ang petsa kapag kumpirmado.")}</p>
              <RequestForm lang={lang} specialistId={id} childId={child.id} childFirstName={first} channel={inApp ? "in_app" : "external"} canUpload={allowed} />
            </>
          )}
        </div>
        <aside className="card h-fit">
          <h2 className="h2 mb-2">{t("Clinic contact", "Contact ng clinic")}</h2>
          <ul className="space-y-1 text-sm">
            {sp.contact_phone && <li><a className="link inline-flex min-h-11 items-center gap-2" href={`tel:${sp.contact_phone.replace(/[^+\d]/g, "")}`}><Phone className="h-4 w-4" aria-hidden />{sp.contact_phone}</a></li>}
            {sp.contact_email && <li><a className="link inline-flex min-h-11 items-center gap-2 break-all" href={`mailto:${sp.contact_email}`}><Mail className="h-4 w-4" aria-hidden />{sp.contact_email}</a></li>}
            {sp.booking_url && <li><a className="link inline-flex min-h-11 items-center gap-2" href={sp.booking_url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" aria-hidden />{t("Booking page", "Booking page")}</a></li>}
            {!sp.contact_phone && !sp.contact_email && !sp.booking_url && sp.website && <li><a className="link inline-flex min-h-11 items-center gap-2" href={sp.website} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" aria-hidden />Website</a></li>}
          </ul>
          {sp.booking_notes && <p className="mt-2 whitespace-pre-line text-sm text-muted">{sp.booking_notes}</p>}
          <p className="mt-3 text-xs text-muted">{t("Your request shares only the nickname, age, concerns and reason you write here.", "Ang nickname, edad, alalahanin at dahilan lang na isinulat mo ang ibinabahagi ng request.")}</p>
        </aside>
      </div>
    </SpecialistShell>
  );
}
