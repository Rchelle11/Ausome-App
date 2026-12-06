"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, BookmarkCheck, LocateFixed } from "lucide-react";
import { Button, ConfirmButton, useToast } from "@/components/ui";
import { FileInput } from "@/components/records/media";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  cancelRequest, createRequest, createShare, deleteConsultation, deleteRequest, deleteShare, recordExternalConfirmation,
  revokeShare, saveConsultation, setAppointmentStatus, setReminder, toggleFavorite, toggleFollowUp, updateFavoriteNote,
} from "@/lib/actions/specialists";
import { CONCERNS, RECORD_TYPES } from "@/lib/specialists/text";

type R = { ok: true } | { ok: false; error: string };

function useAction() {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<R>, success?: string, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) { toast(r.error, "error"); return; }
      if (success) toast(success);
      after?.();
      router.refresh();
    });
  return { pending, run };
}

export function FavoriteButton({ id, saved, lang, compact }: { id: string; saved: boolean; lang: Lang; compact?: boolean }) {
  const fil = lang === "fil";
  const [on, setOn] = useState(saved);
  const { pending, run } = useAction();
  const label = on ? (fil ? "Alisin sa naka-save" : "Remove from saved") : (fil ? "I-save" : "Save");
  return (
    <button type="button" aria-pressed={on} aria-label={label} title={label} disabled={pending}
      onClick={() => { const next = !on; setOn(next); run(() => toggleFavorite(id, next), next ? (fil ? "Na-save" : "Saved") : (fil ? "Inalis" : "Removed"), undefined); }}
      className={cn(compact ? "icon-btn" : "btn-secondary", on && "text-lavender-dark")}>
      {on ? <BookmarkCheck className="h-5 w-5" aria-hidden /> : <Bookmark className="h-5 w-5" aria-hidden />}
      {!compact && <span>{on ? (fil ? "Naka-save" : "Saved") : (fil ? "I-save" : "Save")}</span>}
    </button>
  );
}

export function FavoriteNote({ id, note, lang }: { id: string; note: string | null; lang: Lang }) {
  const fil = lang === "fil";
  const [v, setV] = useState(note ?? "");
  const { pending, run } = useAction();
  return (
    <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => updateFavoriteNote(id, v), fil ? "Na-save ang tala" : "Note saved"); }}>
      <label className="sr-only" htmlFor={`note-${id}`}>{fil ? "Pribadong tala" : "Private note"}</label>
      <input id={`note-${id}`} className="input min-h-10 text-sm" maxLength={300} value={v} onChange={(e) => setV(e.target.value)} placeholder={fil ? "Pribadong tala (hal. tumawag noong Lunes)" : "Private note (e.g. called on Monday)"} />
      <Button variant="tertiary" type="submit" loading={pending}>{fil ? "I-save" : "Save"}</Button>
    </form>
  );
}

/** Uses the browser's location (only when the parent taps it) to sort by distance. */
export function NearMeButton({ lang, params }: { lang: Lang; params: Record<string, string> }) {
  const fil = lang === "fil";
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const active = !!params.lat;
  return (
    <div>
      <button type="button" className={active ? "chip" : "chip"} aria-pressed={active} disabled={busy} onClick={() => {
        const q = new URLSearchParams(params); q.delete("page");
        if (active) { q.delete("lat"); q.delete("lng"); router.push(`/specialists/search?${q}`); return; }
        if (!navigator.geolocation) { setErr(fil ? "Hindi suportado ng browser." : "Your browser doesn't support location."); return; }
        setBusy(true); setErr(null);
        navigator.geolocation.getCurrentPosition((pos) => {
          q.set("lat", pos.coords.latitude.toFixed(3)); q.set("lng", pos.coords.longitude.toFixed(3));
          setBusy(false); router.push(`/specialists/search?${q}`);
        }, () => { setBusy(false); setErr(fil ? "Hindi makuha ang lokasyon. Pumili na lang ng rehiyon." : "Couldn't get your location. Choose a region instead."); }, { timeout: 10000, maximumAge: 600000 });
      }}>
        <LocateFixed className="h-4 w-4" aria-hidden />{busy ? (fil ? "Hinahanap…" : "Locating…") : active ? (fil ? "Malapit sa akin ✓" : "Near me ✓") : (fil ? "Malapit sa akin" : "Near me")}
      </button>
      {err && <p className="mt-1 text-xs text-red-700">{err}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Appointment request
// ---------------------------------------------------------------------------
export function RequestForm({ lang, specialistId, childId, childFirstName, channel, canUpload }: {
  lang: Lang; specialistId: string; childId: string; childFirstName: string; channel: "in_app" | "external"; canUpload: boolean;
}) {
  const fil = lang === "fil";
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [concerns, setConcerns] = useState<string[]>([]);
  const [referral, setReferral] = useState<string | null>(null);
  const [contactMethod, setContactMethod] = useState<"app" | "phone" | "email">(channel === "in_app" ? "app" : "phone");
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setBusy(true); setError(null);
      const r = await createRequest({
        specialist_id: specialistId, child_id: childId, channel,
        child_label: String(f.get("child_label") ?? ""), concerns: concerns as never, reason: String(f.get("reason") ?? ""),
        preferred_mode: String(f.get("preferred_mode")) as "either", preferred_times: String(f.get("preferred_times") ?? ""),
        contact_method: contactMethod, contact_value: String(f.get("contact_value") ?? ""), referral_path: referral,
      });
      setBusy(false);
      if (!r.ok) { setError(r.error); return; }
      toast(channel === "in_app" ? (fil ? "Naipadala ang request" : "Request sent") : (fil ? "Na-save sa iyong appointments" : "Saved to your appointments"));
      router.push(`/specialists/appointments/${r.data?.id}`);
    }}>
      <div>
        <label className="label" htmlFor="child_label">{fil ? "Pangalan o palayaw ng bata" : "Child's first name or nickname"}</label>
        <input id="child_label" name="child_label" className="input" required maxLength={40} defaultValue={childFirstName} />
        <p className="mt-1 text-xs text-muted">{fil ? "Ang edad ay idadagdag nang awtomatiko. Hindi ibinabahagi ang birthday." : "Age is added automatically. The birthday is not shared."}</p>
      </div>
      <fieldset>
        <legend className="label">{fil ? "Mga alalahanin (opsyonal)" : "Concerns (optional)"}</legend>
        <div className="flex flex-wrap gap-2">
          {CONCERNS.map((c) => {
            const on = concerns.includes(c.key);
            return <button key={c.key} type="button" className="chip" aria-pressed={on} onClick={() => setConcerns(on ? concerns.filter((x) => x !== c.key) : [...concerns, c.key])}>{c.emoji} {c.label[lang]}</button>;
          })}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="reason">{fil ? "Dahilan ng konsultasyon" : "Reason for the consultation"}</label>
        <textarea id="reason" name="reason" className="input min-h-28" required minLength={3} maxLength={1500}
          placeholder={fil ? "Ano ang napapansin mo at ano ang gusto mong malaman?" : "What have you noticed, and what would you like help with?"} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="preferred_mode">{fil ? "Gustong paraan" : "Preferred format"}</label>
          <select id="preferred_mode" name="preferred_mode" className="input" defaultValue="either">
            <option value="either">{fil ? "Kahit alin" : "Either"}</option>
            <option value="in_person">{fil ? "Personal" : "In person"}</option>
            <option value="online">Online</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="preferred_times">{fil ? "Gustong araw/oras" : "Preferred days/times"}</label>
          <input id="preferred_times" name="preferred_times" className="input" maxLength={300} placeholder={fil ? "hal. Martes o Huwebes ng umaga" : "e.g. Tue or Thu mornings"} />
        </div>
      </div>
      {channel === "in_app" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="contact_method">{fil ? "Paano ka kokontakin" : "How to reach you"}</label>
            <select id="contact_method" className="input" value={contactMethod} onChange={(e) => setContactMethod(e.target.value as "app")}>
              <option value="app">{fil ? "Sa app lang" : "In the app only"}</option>
              <option value="phone">{fil ? "Telepono" : "Phone"}</option>
              <option value="email">Email</option>
            </select>
          </div>
          {contactMethod !== "app" && (
            <div>
              <label className="label" htmlFor="contact_value">{contactMethod === "phone" ? (fil ? "Numero" : "Phone number") : "Email"}</label>
              <input id="contact_value" name="contact_value" className="input" required maxLength={120} type={contactMethod === "email" ? "email" : "tel"} />
            </div>
          )}
        </div>
      )}
      {canUpload && (
        <div>
          <p className="label">{fil ? "Referral letter (opsyonal)" : "Referral letter (optional)"}</p>
          <FileInput childId={childId} area="referral" value={referral} onChange={setReferral} accept="application/pdf,image/*" />
          <p className="mt-1 text-xs text-muted">{channel === "in_app"
            ? (fil ? "Ang propesyonal na ito lang ang makakabukas, at naitatala ang bawat pagbukas." : "Only this professional can open it, and each opening is logged.")
            : (fil ? "Naka-save nang pribado para madala mo sa clinic." : "Saved privately so you can bring it to the clinic.")}</p>
        </div>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <Button type="submit" loading={busy} className="w-full sm:w-auto">
        {channel === "in_app" ? (fil ? "Ipadala ang request" : "Send request") : (fil ? "I-save at subaybayan" : "Save and track")}
      </Button>
    </form>
  );
}

export function RequestActions({ lang, id, status, channel }: { lang: Lang; id: string; status: string; channel: string }) {
  const fil = lang === "fil";
  const { pending, run } = useAction();
  const router = useRouter();
  const [when, setWhen] = useState("");
  const [mode, setMode] = useState<"in_person" | "online">("in_person");
  const open = !["cancelled", "declined", "confirmed"].includes(status);
  return (
    <div className="space-y-3">
      {channel === "external" && open && (
        <form className="rounded-2xl bg-sage/60 p-3" onSubmit={(e) => { e.preventDefault(); run(() => recordExternalConfirmation(id, when, mode), fil ? "Na-save ang appointment" : "Appointment saved"); }}>
          <p className="text-sm font-medium">{fil ? "Nakakuha ka na ba ng schedule sa clinic?" : "Got a date from the clinic?"}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <label className="sr-only" htmlFor="ext-when">{fil ? "Petsa at oras" : "Date and time"}</label>
            <input id="ext-when" type="datetime-local" className="input" required value={when} onChange={(e) => setWhen(e.target.value)} />
            <label className="sr-only" htmlFor="ext-mode">{fil ? "Paraan" : "Format"}</label>
            <select id="ext-mode" className="input" value={mode} onChange={(e) => setMode(e.target.value as "online")}>
              <option value="in_person">{fil ? "Personal" : "In person"}</option><option value="online">Online</option>
            </select>
            <Button type="submit" loading={pending}>{fil ? "I-save" : "Save"}</Button>
          </div>
        </form>
      )}
      <div className="flex flex-wrap gap-2">
        {open && <ConfirmButton className="btn-secondary" message={fil ? "Kanselahin ang request na ito?" : "Cancel this request?"} onConfirm={() => run(() => cancelRequest(id), fil ? "Kinansela" : "Cancelled")}>{fil ? "Kanselahin" : "Cancel request"}</ConfirmButton>}
        {["cancelled", "declined", "contacted"].includes(status) && (
          <ConfirmButton message={fil ? "Burahin ang request na ito?" : "Delete this request?"} onConfirm={() => run(() => deleteRequest(id), fil ? "Nabura" : "Deleted", () => router.push("/specialists/appointments"))}>{fil ? "Burahin" : "Delete"}</ConfirmButton>
        )}
      </div>
    </div>
  );
}

export function AppointmentControls({ lang, id, status, reminderAt, future }: { lang: Lang; id: string; status: string; reminderAt: string | null; future: boolean }) {
  const fil = lang === "fil";
  const { pending, run } = useAction();
  const [hours, setHours] = useState("24");
  return (
    <div className="flex flex-wrap items-end gap-2">
      {future && status === "scheduled" && (
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => setReminder(id, Number(hours)), fil ? "Naitakda ang paalala" : "Reminder set"); }}>
          <div>
            <label className="label" htmlFor={`rem-${id}`}>{fil ? "Paalala" : "Reminder"}</label>
            <select id={`rem-${id}`} className="input min-h-10" value={hours} onChange={(e) => setHours(e.target.value)}>
              {[1, 3, 24, 48, 72].map((h) => <option key={h} value={h}>{h < 24 ? `${h} ${fil ? "oras bago" : h === 1 ? "hour before" : "hours before"}` : `${h / 24} ${fil ? "araw bago" : h === 24 ? "day before" : "days before"}`}</option>)}
            </select>
          </div>
          <Button type="submit" variant="tertiary" loading={pending}>{reminderAt ? (fil ? "Palitan" : "Update") : (fil ? "Itakda" : "Set")}</Button>
        </form>
      )}
      <div>
        <label className="label" htmlFor={`st-${id}`}>Status</label>
        <select id={`st-${id}`} className="input min-h-10" defaultValue={status} disabled={pending}
          onChange={(e) => run(() => setAppointmentStatus(id, e.target.value as "completed"), fil ? "Na-update" : "Updated")}>
          <option value="scheduled">{fil ? "Naka-schedule" : "Scheduled"}</option>
          <option value="completed">{fil ? "Tapos na" : "Completed"}</option>
          <option value="cancelled">{fil ? "Kinansela" : "Cancelled"}</option>
          <option value="missed">{fil ? "Hindi natuloy" : "Missed"}</option>
        </select>
      </div>
    </div>
  );
}

export function ConsultationForm({ lang, childId, appointmentId, specialistId, professionalName, canUpload, onDone }: {
  lang: Lang; childId: string; appointmentId?: string | null; specialistId?: string | null; professionalName?: string | null; canUpload: boolean; onDone?: () => void;
}) {
  const fil = lang === "fil";
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doc, setDoc] = useState<string | null>(null);
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setBusy(true); setError(null);
      const r = await saveConsultation({
        child_id: childId, appointment_id: appointmentId ?? null, specialist_id: specialistId ?? null,
        professional_name: String(f.get("professional_name") ?? ""), consultation_date: String(f.get("consultation_date")),
        notes: String(f.get("notes") ?? ""), recommendations: String(f.get("recommendations") ?? ""),
        follow_up_date: String(f.get("follow_up_date") ?? ""), document_path: doc,
      });
      setBusy(false);
      if (!r.ok) { setError(r.error); return; }
      toast(fil ? "Na-save ang tala" : "Consultation saved");
      (e.target as HTMLFormElement).reset(); setDoc(null); onDone?.(); router.refresh();
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="c-name">{fil ? "Propesyonal" : "Professional"}</label><input id="c-name" name="professional_name" className="input" maxLength={120} defaultValue={professionalName ?? ""} /></div>
        <div><label className="label" htmlFor="c-date">{fil ? "Petsa" : "Date"}</label><input id="c-date" name="consultation_date" type="date" className="input" required defaultValue={new Date().toISOString().slice(0, 10)} /></div>
      </div>
      <div><label className="label" htmlFor="c-notes">{fil ? "Ano ang napag-usapan" : "What was discussed"}</label><textarea id="c-notes" name="notes" className="input min-h-24" maxLength={5000} /></div>
      <div><label className="label" htmlFor="c-rec">{fil ? "Mga rekomendasyon" : "Recommendations"}</label><textarea id="c-rec" name="recommendations" className="input min-h-20" maxLength={3000} /></div>
      <div><label className="label" htmlFor="c-fu">{fil ? "Follow-up na petsa (opsyonal)" : "Follow-up date (optional)"}</label><input id="c-fu" name="follow_up_date" type="date" className="input" /></div>
      {canUpload && <div><p className="label">{fil ? "Dokumento (opsyonal)" : "Document (optional)"}</p><FileInput childId={childId} area="consultation" value={doc} onChange={setDoc} accept="application/pdf,image/*" /></div>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <Button type="submit" loading={busy}>{fil ? "I-save ang tala" : "Save consultation"}</Button>
    </form>
  );
}

export function ConsultationRowActions({ lang, id, followUpDone, hasFollowUp }: { lang: Lang; id: string; followUpDone: boolean; hasFollowUp: boolean }) {
  const fil = lang === "fil";
  const { pending, run } = useAction();
  return (
    <div className="flex flex-wrap gap-2">
      {hasFollowUp && (
        <label className="chip cursor-pointer" aria-pressed={followUpDone}>
          <input type="checkbox" className="sr-only" checked={followUpDone} disabled={pending} onChange={(e) => run(() => toggleFollowUp(id, e.target.checked))} />
          {followUpDone ? "✓ " : ""}{fil ? "Tapos na ang follow-up" : "Follow-up done"}
        </label>
      )}
      <ConfirmButton className="btn-ghost min-h-10 text-red-700" message={fil ? "Burahin ang talang ito?" : "Delete this consultation note?"} onConfirm={() => run(() => deleteConsultation(id), fil ? "Nabura" : "Deleted")}>{fil ? "Burahin" : "Delete"}</ConfirmButton>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Record sharing
// ---------------------------------------------------------------------------
export function ShareForm({ lang, childId, childFirstName, specialists }: {
  lang: Lang; childId: string; childFirstName: string; specialists: { id: string; label: string }[];
}) {
  const fil = lang === "fil";
  const toast = useToast();
  const router = useRouter();
  const [types, setTypes] = useState<string[]>(["profile_summary"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const plus = (days: number) => iso(new Date(today.getTime() + days * 86400000));
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setBusy(true); setError(null);
      const r = await createShare({
        child_id: childId, specialist_id: String(f.get("specialist_id")), child_label: String(f.get("child_label") ?? ""),
        record_types: types as never, records_from: String(f.get("records_from")), expires_on: String(f.get("expires_on")),
        message: String(f.get("message") ?? ""), consent: f.get("consent") === "on" ? true : (false as never),
      });
      setBusy(false);
      if (!r.ok) { setError(r.error); return; }
      toast(fil ? "Naibahagi ang mga record" : "Records shared");
      (e.target as HTMLFormElement).reset(); setTypes(["profile_summary"]); router.refresh();
    }}>
      <div>
        <label className="label" htmlFor="sh-sp">{fil ? "Propesyonal" : "Professional"}</label>
        <select id="sh-sp" name="specialist_id" className="input" required>
          {specialists.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="sh-label">{fil ? "Pangalang makikita nila" : "Name they will see"}</label>
        <input id="sh-label" name="child_label" className="input" required maxLength={40} defaultValue={childFirstName} />
      </div>
      <fieldset>
        <legend className="label">{fil ? "Ano ang ibabahagi" : "What to share"}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {RECORD_TYPES.map((r) => {
            const on = types.includes(r.key);
            return (
              <label key={r.key} className={cn("flex min-h-11 cursor-pointer items-start gap-2 rounded-2xl border p-3 text-sm transition-colors", on ? "border-lavender bg-lavender-soft" : "border-line bg-white hover:bg-lavender-soft/50")}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--color-lavender-strong)]" checked={on} onChange={() => setTypes(on ? types.filter((x) => x !== r.key) : [...types, r.key])} />
                <span><span className="font-medium">{r.emoji} {r.label[lang]}</span><span className="block text-xs text-muted">{r.hint[lang]}</span></span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="sh-from">{fil ? "Mga record mula" : "Records from"}</label>
          <input id="sh-from" name="records_from" type="date" className="input" required defaultValue={plus(-180)} max={iso(today)} />
        </div>
        <div>
          <label className="label" htmlFor="sh-exp">{fil ? "Matatapos sa" : "Access ends on"}</label>
          <input id="sh-exp" name="expires_on" type="date" className="input" required defaultValue={plus(90)} min={plus(1)} max={plus(365)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="sh-msg">{fil ? "Mensahe (opsyonal)" : "Message (optional)"}</label>
        <textarea id="sh-msg" name="message" className="input min-h-20" maxLength={500} />
      </div>
      <label className="flex items-start gap-2 rounded-2xl bg-cream p-3 text-sm">
        <input type="checkbox" name="consent" required className="mt-0.5 h-4 w-4 accent-[var(--color-lavender-strong)]" />
        <span>{fil
          ? "Pumapayag akong makita ng propesyonal na ito ang mga napiling record hanggang sa petsang itinakda. Alam kong puwede ko itong bawiin anumang oras, at naitatala ang bawat pagtingin nila (Data Privacy Act, RA 10173)."
          : "I consent to this professional viewing the selected records until the end date. I know I can revoke access at any time, and each time they view a record it is logged (Data Privacy Act, RA 10173)."}</span>
      </label>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <Button type="submit" loading={busy}>{fil ? "Ibahagi" : "Share records"}</Button>
    </form>
  );
}

export function ShareActions({ lang, id, active }: { lang: Lang; id: string; active: boolean }) {
  const fil = lang === "fil";
  const { run } = useAction();
  return active ? (
    <ConfirmButton className="btn-danger min-h-10" message={fil ? "Bawiin ang access? Hindi na nila makikita ang mga record." : "Revoke access? They will no longer see these records."}
      onConfirm={() => run(() => revokeShare(id), fil ? "Binawi ang access" : "Access revoked")}>{fil ? "Bawiin" : "Revoke access"}</ConfirmButton>
  ) : (
    <ConfirmButton className="btn-ghost min-h-10" message={fil ? "Burahin ang share na ito at ang kasaysayan nito?" : "Delete this share and its access history?"}
      onConfirm={() => run(() => deleteShare(id), fil ? "Nabura" : "Deleted")}>{fil ? "Burahin" : "Delete"}</ConfirmButton>
  );
}
