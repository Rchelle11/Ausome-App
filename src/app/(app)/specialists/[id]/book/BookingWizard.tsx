"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { bookSlot, getOpenSlots, type Slot } from "@/lib/actions/booking";
import { CONCERNS, peso, phDateKey, phTime, SERVICES } from "@/lib/specialists/text";
import { Alert, Button, Spinner } from "@/components/ui";
import { cn } from "@/lib/utils";

type Props = {
  lang: Lang; specialistId: string; specialistName: string;
  kids: { id: string; name: string }[]; services: string[]; modes: ("in_person" | "online")[];
  clinics: { id: string; name: string }[]; docs: { id: string; name: string; childId: string }[];
  settings: { slotMinutes: number; feeInPerson: number | null; feeOnline: number | null; policy: string | null; maxDays: number };
};

const STEP_NAMES: [string, string][] = [
  ["Child", "Bata"], ["Visit type", "Uri ng pagbisita"], ["In person or online", "Personal o online"], ["Date", "Petsa"], ["Time", "Oras"],
  ["Concerns", "Alalahanin"], ["Notes", "Tala"], ["Documents", "Dokumento"], ["Review", "Suriin"], ["Sent", "Naipadala"],
];

const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(d);

export function BookingWizard({ lang, specialistId, specialistName, kids, services, modes, clinics, docs, settings }: Props) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const [step, setStep] = useState(kids.length === 1 ? 2 : 1);
  const [childId, setChildId] = useState(kids.length === 1 ? kids[0].id : "");
  const [service, setService] = useState(services.includes("consultation") ? "consultation" : services[0] ?? "");
  const [mode, setMode] = useState<"in_person" | "online">(modes[0] ?? "in_person");
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [concerns, setConcerns] = useState<string[]>([]);
  const [label, setLabel] = useState("");
  const [reason, setReason] = useState("");
  const [docId, setDocId] = useState("");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const child = kids.find((k) => k.id === childId);
  useEffect(() => { if (child && !label) setLabel(child.name.split(/\s+/)[0].slice(0, 40)); }, [child, label]);

  const loadSlots = async () => {
    setLoadingSlots(true); setError(null);
    const from = ymd(new Date());
    const to = ymd(new Date(Date.now() + Math.min(settings.maxDays, 60) * 86400000));
    const r = await getOpenSlots(specialistId, from, to, mode);
    setLoadingSlots(false);
    if (!r.ok) { setError(r.error); setSlots([]); return; }
    setSlots(r.data ?? []);
  };
  useEffect(() => { if (step === 4) { setSlots(null); setDay(null); setSlot(null); void loadSlots(); } }, [step, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const byDay = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const s of slots ?? []) { const k = phDateKey(s.starts_at); m.set(k, [...(m.get(k) ?? []), s]); }
    return m;
  }, [slots]);

  const fee = mode === "online" ? settings.feeOnline : settings.feeInPerson;
  const clinicName = slot?.clinic_id ? clinics.find((c) => c.id === slot.clinic_id)?.name : null;
  const childDocs = docs.filter((d) => d.childId === childId);

  const canNext: Record<number, boolean> = {
    1: !!childId, 2: true, 3: !!mode, 4: !!day, 5: !!slot, 6: true, 7: label.trim().length > 0 && reason.trim().length >= 3, 8: true,
  };
  const next = () => setStep((s) => Math.min(9, s + 1));
  const back = () => setStep((s) => Math.max(kids.length === 1 ? 2 : 1, s - 1));

  const submit = async () => {
    if (!slot) return;
    setBusy(true); setError(null);
    const r = await bookSlot({ specialist_id: specialistId, child_id: childId, starts_at: slot.starts_at, mode, service: service || undefined,
      child_label: label, concerns: concerns as never, reason, document_id: docId || null });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      if (/taken|bakante/i.test(r.error)) { setStep(4); }
      return;
    }
    setStep(10);
  };

  const choice = (active: boolean) => cn("flex min-h-12 w-full items-center gap-3 rounded-2xl border p-3 text-left transition",
    active ? "border-lavender bg-lavender-soft/70 font-semibold" : "border-line bg-white hover:bg-lavender-soft/40");

  return (
    <div className="card mt-3">
      <div className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Step", "Hakbang")} {step} / 10 · {STEP_NAMES[step - 1][fil ? 1 : 0]}</p>
        <div className="mt-2 h-2 rounded-full bg-lavender-soft" aria-hidden><div className="h-2 rounded-full bg-lavender-strong transition-all" style={{ width: `${step * 10}%` }} /></div>
      </div>

      {step === 1 && (
        <fieldset><legend className="h2 mb-3">{t("Who is the appointment for?", "Para kanino ang appointment?")}</legend>
          <div className="space-y-2">{kids.map((k) => (
            <button key={k.id} type="button" className={choice(childId === k.id)} onClick={() => { setChildId(k.id); setLabel(k.name.split(/\s+/)[0].slice(0, 40)); setDocId(""); }}>{k.name}</button>
          ))}</div></fieldset>
      )}

      {step === 2 && (
        <fieldset><legend className="h2 mb-3">{t("What kind of visit?", "Anong uri ng pagbisita?")}</legend>
          <div className="space-y-2">
            {(services.length ? services : ["consultation"]).map((s) => (
              <button key={s} type="button" className={choice(service === s)} onClick={() => setService(s)}>{SERVICES[s]?.[lang] ?? s}</button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">{t(`Each booking is about ${settings.slotMinutes} minutes.`, `Mga ${settings.slotMinutes} minuto ang bawat booking.`)}</p>
        </fieldset>
      )}

      {step === 3 && (
        <fieldset><legend className="h2 mb-3">{t("In person or online?", "Personal o online?")}</legend>
          <div className="space-y-2">
            {modes.map((m) => {
              const f = m === "online" ? settings.feeOnline : settings.feeInPerson;
              return (
                <button key={m} type="button" className={choice(mode === m)} onClick={() => setMode(m)}>
                  <span className="flex-1">{m === "online" ? t("Online", "Online") : t("In person at the clinic", "Personal sa clinic")}</span>
                  {f != null && <span className="text-sm text-muted">{peso(f)}</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {step === 4 && (
        <div>
          <h2 className="h2 mb-1">{t("Choose a date", "Pumili ng petsa")}</h2>
          <p className="mb-3 text-xs text-muted">{t("Times are Philippine time. Only dates with free times are shown.", "Oras sa Pilipinas. Mga petsang may bakanteng oras lang ang ipinapakita.")}</p>
          {loadingSlots || slots === null ? <p className="flex items-center gap-2 text-sm text-muted"><Spinner />{t("Checking free times…", "Tinitingnan ang bakanteng oras…")}</p>
            : byDay.size === 0 ? <Alert tone="info">{t("No free times in the coming weeks. Try the other visit type, or send a request instead.", "Walang bakanteng oras sa mga susunod na linggo. Subukan ang ibang uri, o magpadala na lang ng request.")}</Alert>
            : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {[...byDay.entries()].map(([k, list]) => (
                  <button key={k} type="button" onClick={() => { setDay(k); setSlot(null); }}
                    className={cn("rounded-2xl border p-2 text-center text-sm", day === k ? "border-lavender bg-lavender-strong text-white" : "border-line bg-white hover:bg-lavender-soft")}>
                    <span className="block font-semibold">{phTime(list[0].starts_at, lang, { weekday: "short" })}</span>
                    <span className="block">{phTime(list[0].starts_at, lang, { day: "numeric", month: "short" })}</span>
                    <span className={cn("block text-[11px]", day === k ? "text-white/90" : "text-muted")}>{list.length} {t("free", "bakante")}</span>
                  </button>
                ))}
              </div>
            )}
        </div>
      )}

      {step === 5 && day && (
        <div>
          <h2 className="h2 mb-3">{t("Choose a time", "Pumili ng oras")} · {phTime(byDay.get(day)![0].starts_at, lang, { weekday: "long", day: "numeric", month: "long" })}</h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {(byDay.get(day) ?? []).map((s) => (
              <button key={s.starts_at} type="button" onClick={() => setSlot(s)}
                className={cn("min-h-11 rounded-2xl border p-2 text-sm font-medium", slot?.starts_at === s.starts_at ? "border-lavender bg-lavender-strong text-white" : "border-line bg-white hover:bg-lavender-soft")}>
                {phTime(s.starts_at, lang, { hour: "numeric", minute: "2-digit" })}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 6 && (
        <fieldset><legend className="h2 mb-1">{t("What would you like help with?", "Saan mo gustong humingi ng tulong?")}</legend>
          <p className="mb-3 text-xs text-muted">{t("Optional. Choose any that apply.", "Opsyonal. Piliin ang mga angkop.")}</p>
          <div className="flex flex-wrap gap-2">
            {CONCERNS.map((c) => {
              const on = concerns.includes(c.key);
              return <button key={c.key} type="button" aria-pressed={on} onClick={() => setConcerns(on ? concerns.filter((x) => x !== c.key) : [...concerns, c.key])}
                className={cn("min-h-11 rounded-full border px-4 text-sm", on ? "border-lavender bg-lavender-strong text-white" : "border-line bg-white")}>{c.emoji} {c.label[lang]}</button>;
            })}
          </div>
        </fieldset>
      )}

      {step === 7 && (
        <div className="space-y-3">
          <h2 className="h2">{t("A few details for the professional", "Ilang detalye para sa propesyonal")}</h2>
          <div><label className="label" htmlFor="b-label">{t("Child's nickname (shown to the professional)", "Palayaw ng bata (makikita ng propesyonal)")}</label>
            <input id="b-label" className="input" maxLength={40} value={label} onChange={(e) => setLabel(e.target.value)} /></div>
          <div><label className="label" htmlFor="b-reason">{t("Why are you booking?", "Bakit ka nagbo-book?")}</label>
            <textarea id="b-reason" className="input min-h-28" maxLength={1500} value={reason} onChange={(e) => setReason(e.target.value)}
              placeholder={t("e.g. We'd like a speech check. She says about 10 words at 2½ years.", "hal. Gusto naming ipa-check ang pagsasalita. Mga 10 salita sa edad na 2½.")} /></div>
          <p className="text-xs text-muted">{t("Only the nickname, age, concerns and what you write here are shared. Not the full name or birthday.", "Ang palayaw, edad, alalahanin at isinulat mo lang ang ibinabahagi. Hindi ang buong pangalan o birthday.")}</p>
        </div>
      )}

      {step === 8 && (
        <div>
          <h2 className="h2 mb-1">{t("Attach a referral or report", "Maglakip ng referral o report")}</h2>
          <p className="mb-3 text-xs text-muted">{t("Optional. The professional can open it only for this booking.", "Opsyonal. Mabubuksan lang ito ng propesyonal para sa booking na ito.")}</p>
          <select className="input" value={docId} onChange={(e) => setDocId(e.target.value)} aria-label={t("Document", "Dokumento")}>
            <option value="">{t("No document", "Walang dokumento")}</option>
            {childDocs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          {childDocs.length === 0 && <p className="mt-2 text-xs text-muted">{t("You can upload documents under My Child → Therapy.", "Puwedeng mag-upload sa My Child → Therapy.")}</p>}
        </div>
      )}

      {step === 9 && slot && (
        <div className="space-y-3">
          <h2 className="h2">{t("Check and send", "Suriin at ipadala")}</h2>
          <dl className="grid gap-2 rounded-2xl bg-lavender-soft/50 p-4 text-sm sm:grid-cols-2">
            <div><dt className="text-muted">{t("Professional", "Propesyonal")}</dt><dd className="font-medium">{specialistName}</dd></div>
            <div><dt className="text-muted">{t("For", "Para kay")}</dt><dd className="font-medium">{child?.name}</dd></div>
            <div><dt className="text-muted">{t("When", "Kailan")}</dt><dd className="font-medium">{phTime(slot.starts_at, lang, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</dd></div>
            <div><dt className="text-muted">{t("Where", "Saan")}</dt><dd className="font-medium">{mode === "online" ? "Online" : clinicName ?? t("At the clinic", "Sa clinic")}</dd></div>
            <div><dt className="text-muted">{t("Visit", "Pagbisita")}</dt><dd>{SERVICES[service]?.[lang] ?? t("Consultation", "Konsultasyon")}</dd></div>
            {fee != null && <div><dt className="text-muted">{t("Fee (paid to the clinic)", "Bayad (sa clinic)")}</dt><dd>{peso(fee)}</dd></div>}
          </dl>
          {settings.policy && <p className="text-sm"><span className="font-medium">{t("Cancellation policy", "Patakaran sa pagkansela")}: </span>{settings.policy}</p>}
          <Alert tone="info">{t("This is a request. The time is held for you, but it is not confirmed until the professional confirms it. You'll get a notification.", "Request pa lang ito. Nakareserba ang oras para sa iyo, pero hindi pa kumpirmado hangga't hindi kinukumpirma ng propesyonal. Aabisuhan ka.")}</Alert>
        </div>
      )}

      {step === 10 && slot && (
        <div className="py-4 text-center">
          <CalendarCheck className="mx-auto h-12 w-12 text-lavender-dark" aria-hidden />
          <h2 className="h2 mt-2">{t("Request sent", "Naipadala ang request")}</h2>
          <p className="mt-1 text-sm text-muted">{phTime(slot.starts_at, lang, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })} · {t("waiting for the professional to confirm", "naghihintay ng kumpirmasyon ng propesyonal")}</p>
          <Link href="/specialists/appointments" className="btn-primary mt-4">{t("See my appointments", "Tingnan ang mga appointment ko")}</Link>
        </div>
      )}

      {error && <div className="mt-3"><Alert tone="danger">{error}</Alert></div>}

      {step < 10 && (
        <div className="mt-5 flex items-center justify-between gap-2">
          {step > (kids.length === 1 ? 2 : 1) ? <Button variant="ghost" onClick={back}><ChevronLeft className="h-4 w-4" />{t("Back", "Bumalik")}</Button> : <span />}
          {step < 9
            ? <Button onClick={next} disabled={!canNext[step]}>{t("Next", "Susunod")}<ChevronRight className="h-4 w-4" /></Button>
            : <Button onClick={submit} loading={busy}>{t("Send booking request", "Ipadala ang booking request")}</Button>}
        </div>
      )}
    </div>
  );
}
