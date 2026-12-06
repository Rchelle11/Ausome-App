import { PlusGate } from "@/components/billing/PlusGate";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Mail, MapPin, Phone } from "lucide-react";
import { getSession, getPlan } from "@/lib/session";
import { regionName, WEEKDAYS } from "@/lib/specialists/text";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui";
import { SpecialistShell } from "../../_ui";

export const metadata = { title: "Clinic" };

const KIND: Record<string, [string, string]> = {
  hospital: ["Hospital", "Ospital"], clinic: ["Clinic", "Clinic"], therapy_center: ["Therapy center", "Therapy center"],
  school: ["School", "Paaralan"], online_practice: ["Online practice", "Online na praktis"], other: ["Other", "Iba pa"],
};

export default async function ClinicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, profile } = await getSession();
  if (!(await getPlan()).plus) return <PlusGate lang={profile.language} feature={profile.language === "fil" ? "Kasama sa Plus ang Find a Specialist: mga beripikadong propesyonal, kredensyal, clinic, booking at mensahe." : "Find a Specialist is part of Plus: verified professionals, credentials, clinics, booking and messaging."} />;
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const { data } = await supabase.from("specialist_clinics").select(
    "id,name,kind,role,phone,email,website,schedule_notes,verified_at,specialist_id," +
    "locations:clinic_locations(id,address_line,barangay,city,province,region,postal_code,latitude,longitude,maps_url,is_primary)," +
    "specialist:specialists(id,full_name,credentials_suffix,is_seed)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const c = data as unknown as {
    id: string; name: string; kind: string; role: string | null; phone: string | null; email: string | null; website: string | null; schedule_notes: string | null;
    verified_at: string | null; specialist_id: string;
    locations: { id: string; address_line: string; barangay: string | null; city: string; province: string | null; region: string; postal_code: string | null; latitude: number | null; longitude: number | null; maps_url: string | null }[];
    specialist: { id: string; full_name: string; credentials_suffix: string | null; is_seed: boolean } | null;
  };
  const { data: hours } = await supabase.from("specialist_availability").select("id,weekday,start_time,end_time,mode,verified_at").eq("clinic_id", id).order("weekday").order("start_time");

  return (
    <SpecialistShell lang={lang} tab="directory">
      {c.specialist && <Link href={`/specialists/${c.specialist.id}`} className="link mb-3 inline-block text-sm">← {c.specialist.full_name}</Link>}
      <div className="card">
        <h2 className="h1">{c.name}</h2>
        <p className="mt-1 text-muted">{KIND[c.kind]?.[fil ? 1 : 0]}{c.role ? ` · ${c.role}` : ""}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {c.specialist?.is_seed && <Badge tone="amber">{t("Sample listing", "Sample lang")}</Badge>}
          {c.verified_at ? <Badge tone="sage">{t("Clinic details checked", "Nasuri ang detalye ng clinic")} · {formatDate(c.verified_at)}</Badge> : <Badge tone="gray">{t("Clinic details not yet checked", "Hindi pa nasusuri ang clinic")}</Badge>}
        </div>
        <ul className="mt-4 space-y-3 text-sm">
          {c.locations.map((l) => {
            const map = l.maps_url ?? (l.latitude != null && l.longitude != null ? `https://www.google.com/maps/search/?api=1&query=${l.latitude},${l.longitude}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([c.name, l.address_line, l.city].join(", "))}`);
            return (
              <li key={l.id} className="flex gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-lavender-dark" aria-hidden />
                <span>{[l.address_line, l.barangay, l.city, l.province, regionName(l.region), l.postal_code].filter(Boolean).join(", ")}
                  <a href={map} target="_blank" rel="noopener noreferrer" className="link ml-2 inline-flex items-center gap-1">{t("Open map", "Buksan ang mapa")}<ExternalLink className="h-3 w-3" aria-hidden /></a></span>
              </li>
            );
          })}
          {c.phone && <li><a className="link inline-flex min-h-11 items-center gap-2" href={`tel:${c.phone.replace(/[^+\d]/g, "")}`}><Phone className="h-4 w-4" aria-hidden />{c.phone}</a></li>}
          {c.email && <li><a className="link inline-flex min-h-11 items-center gap-2" href={`mailto:${c.email}`}><Mail className="h-4 w-4" aria-hidden />{c.email}</a></li>}
          {c.website && <li><a className="link inline-flex min-h-11 items-center gap-2" href={c.website} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" aria-hidden />{t("Website", "Website")}</a></li>}
        </ul>
        {c.schedule_notes && <p className="mt-3 whitespace-pre-line rounded-xl bg-cream p-3 text-sm">{c.schedule_notes}</p>}
      </div>
      {(hours ?? []).length > 0 && (
        <div className="card mt-4">
          <h3 className="h2">{t("Clinic hours", "Oras ng clinic")}</h3>
          <p className="mb-2 text-xs text-muted">{t("Regular schedule, not live open slots. Please confirm with the clinic.", "Regular na schedule, hindi live na bakanteng slot. Kumpirmahin sa clinic.")}</p>
          <ul className="space-y-1 text-sm">{(hours ?? []).map((h) => <li key={h.id} className="flex justify-between"><span className="font-medium">{WEEKDAYS[h.weekday][lang]}</span><span>{h.start_time.slice(0, 5)}–{h.end_time.slice(0, 5)}{h.mode === "online" ? " · online" : ""}{h.verified_at ? " ✓" : ""}</span></li>)}</ul>
        </div>
      )}
    </SpecialistShell>
  );
}
