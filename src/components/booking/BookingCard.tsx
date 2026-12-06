"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import { getOpenSlots, updateBooking, type BookingAction, type Slot } from "@/lib/actions/booking";
import { BOOKING_STATUS, CONCERNS, peso, phDateKey, phTime, SERVICES } from "@/lib/specialists/text";
import { Badge, Button, Modal, Spinner, useToast } from "@/components/ui";
import { MessageButton } from "@/components/messages/MessageButton";
import { cn } from "@/lib/utils";

export type BookingRow = {
  id: string; status: string; mode: string; starts_at: string; ends_at: string; service: string | null; child_label: string; child_age_months: number | null;
  concerns: string[]; reason: string; proposed_starts_at: string | null; professional_message: string | null; parent_message: string | null;
  fee_quoted: number | null; specialist_id: string; parent_id?: string; specialist_name?: string; clinic_name?: string | null; referral_name?: string | null;
};

export function BookingCard({ lang, row, role }: { lang: Lang; row: BookingRow; role: "parent" | "professional" }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const st = BOOKING_STATUS[row.status];
  const past = Date.parse(row.starts_at) < Date.now();
  const when = phTime(row.starts_at, lang, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

  return (
    <div className="card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{role === "parent" ? row.specialist_name : `${row.child_label}${row.child_age_months != null ? ` · ${Math.floor(row.child_age_months / 12)}y ${row.child_age_months % 12}m` : ""}`}</p>
          <p className="text-sm">{when} · {row.mode === "online" ? "Online" : row.clinic_name ?? t("In person", "Personal")}</p>
          <p className="text-xs text-muted">{SERVICES[row.service ?? ""]?.[lang] ?? t("Consultation", "Konsultasyon")}{row.fee_quoted != null ? ` · ${peso(row.fee_quoted)}` : ""}</p>
        </div>
        <Badge tone={st?.tone ?? "gray"}>{st?.label[lang] ?? row.status}</Badge>
      </div>
      {role === "professional" && (
        <>
          {row.concerns.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{row.concerns.map((c) => <Badge key={c} tone="lavender">{CONCERNS.find((x) => x.key === c)?.label[lang] ?? c}</Badge>)}</div>}
          <p className="mt-2 whitespace-pre-line text-sm">{row.reason}</p>
          {row.referral_name && <p className="mt-1 text-xs text-muted">📎 {row.referral_name}</p>}
        </>
      )}
      {row.proposed_starts_at && (
        <p className="mt-2 rounded-xl bg-sky/60 p-2 text-sm">
          {row.status === "alternative_proposed" ? t("Suggested time", "Iminungkahing oras") : t("Requested new time", "Hiniling na bagong oras")}:{" "}
          <span className="font-semibold">{phTime(row.proposed_starts_at, lang, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
        </p>
      )}
      {row.professional_message && <p className="mt-2 text-sm"><span className="text-muted">{role === "parent" ? t("Professional", "Propesyonal") : t("You", "Ikaw")}: </span>{row.professional_message}</p>}
      {row.parent_message && <p className="mt-1 text-sm"><span className="text-muted">{role === "parent" ? t("You", "Ikaw") : t("Parent", "Magulang")}: </span>{row.parent_message}</p>}
      <div className="mt-3 flex flex-wrap items-start gap-2">
        <Actions lang={lang} row={row} role={role} past={past} />
        {(role === "parent" || row.parent_id) && <MessageButton lang={lang} variant="ghost" specialistId={row.specialist_id} parentId={role === "professional" ? row.parent_id : undefined} bookingId={row.id} />}
      </div>
    </div>
  );
}

function Actions({ lang, row, role, past }: { lang: Lang; row: BookingRow; role: "parent" | "professional"; past: boolean }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | { action: BookingAction; title: string; needTime?: "free" | "slots"; needMessage?: boolean }>(null);

  const run = async (action: BookingAction, message?: string, startsAt?: string) => {
    setBusy(action);
    const r = await updateBooking(row.id, action, message, startsAt);
    setBusy(null);
    if (!r.ok) { toast(r.error, "error"); return false; }
    toast(t("Updated", "Na-update")); setDialog(null); router.refresh(); return true;
  };

  const btns: { action: BookingAction; label: string; variant?: "primary" | "secondary" | "ghost" | "danger"; dialog?: typeof dialog }[] = [];
  if (role === "professional") {
    if (row.status === "pending") {
      btns.push({ action: "confirm", label: t("Confirm", "Kumpirmahin") });
      btns.push({ action: "propose", label: t("Suggest another time", "Magmungkahi ng ibang oras"), variant: "secondary", dialog: { action: "propose", title: t("Suggest another time", "Magmungkahi ng ibang oras"), needTime: "free", needMessage: true } });
      btns.push({ action: "decline", label: t("Decline", "Tanggihan"), variant: "ghost", dialog: { action: "decline", title: t("Decline this request", "Tanggihan ang request"), needMessage: true } });
    }
    if (row.status === "reschedule_requested") {
      btns.push({ action: "accept_reschedule", label: t("Accept new time", "Tanggapin ang bagong oras") });
      btns.push({ action: "decline_reschedule", label: t("Keep original time", "Panatilihin ang orihinal"), variant: "secondary", dialog: { action: "decline_reschedule", title: t("Keep the original time", "Panatilihin ang orihinal na oras"), needMessage: true } });
    }
    if (row.status === "confirmed" && past) {
      btns.push({ action: "complete", label: t("Mark completed", "Markahang tapos") });
      btns.push({ action: "no_show", label: t("No show", "Hindi dumating"), variant: "ghost" });
    }
    if (["confirmed", "reschedule_requested"].includes(row.status) && !past) {
      btns.push({ action: "cancel", label: t("Cancel", "Kanselahin"), variant: "ghost", dialog: { action: "cancel", title: t("Cancel this appointment", "Kanselahin ang appointment"), needMessage: true } });
    }
  } else {
    if (row.status === "alternative_proposed") {
      btns.push({ action: "accept_alternative", label: t("Accept suggested time", "Tanggapin ang iminungkahing oras") });
    }
    if (row.status === "confirmed" && !past) {
      btns.push({ action: "request_reschedule", label: t("Request another time", "Humiling ng ibang oras"), variant: "secondary", dialog: { action: "request_reschedule", title: t("Request another time", "Humiling ng ibang oras"), needTime: "slots", needMessage: true } });
    }
    if (["pending", "confirmed", "alternative_proposed", "reschedule_requested"].includes(row.status) && !past) {
      btns.push({ action: "cancel", label: t("Cancel booking", "Kanselahin ang booking"), variant: "ghost", dialog: { action: "cancel", title: t("Cancel this booking?", "Kanselahin ang booking?"), needMessage: true } });
    }
  }
  if (btns.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {btns.map((b) => (
        <Button key={b.action} variant={b.variant ?? "primary"} loading={busy === b.action} onClick={() => (b.dialog ? setDialog(b.dialog) : run(b.action))}>{b.label}</Button>
      ))}
      {dialog && <ActionDialog lang={lang} row={row} spec={dialog} role={role} onClose={() => setDialog(null)} onRun={run} />}
    </div>
  );
}

function ActionDialog({ lang, row, spec, role, onClose, onRun }: {
  lang: Lang; row: BookingRow; role: "parent" | "professional";
  spec: { action: BookingAction; title: string; needTime?: "free" | "slots"; needMessage?: boolean };
  onClose: () => void; onRun: (a: BookingAction, m?: string, s?: string) => Promise<boolean>;
}) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const [msg, setMsg] = useState("");
  const [local, setLocal] = useState("");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const requireMsg = spec.action === "cancel" && role === "professional";

  useEffect(() => {
    if (spec.needTime !== "slots") return;
    const fmt = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(d);
    let live = true;
    getOpenSlots(row.specialist_id, fmt(new Date()), fmt(new Date(Date.now() + 45 * 86400000)), row.mode as "online" | "in_person")
      .then((r) => { if (live) setSlots(r.ok ? r.data ?? [] : []); });
    return () => { live = false; };
  }, [spec.needTime, row.specialist_id, row.mode]);

  const startsAt = spec.needTime === "free" ? (local ? new Date(`${local}:00+08:00`).toISOString() : undefined) : pick ?? undefined;
  const ready = (!spec.needTime || !!startsAt) && (!requireMsg || msg.trim().length > 0);

  return (
    <Modal open onClose={onClose} title={spec.title}>
      <div className="space-y-3">
        {spec.needTime === "free" && (
          <div><label className="label" htmlFor={`pt-${row.id}`}>{t("Date and time (Philippine time)", "Petsa at oras (oras sa Pilipinas)")}</label>
            <input id={`pt-${row.id}`} type="datetime-local" className="input" value={local} onChange={(e) => setLocal(e.target.value)} /></div>
        )}
        {spec.needTime === "slots" && (
          slots === null ? <p className="flex items-center gap-2 text-sm text-muted"><Spinner />{t("Checking free times…", "Tinitingnan ang bakanteng oras…")}</p>
            : slots.length === 0 ? <p className="text-sm text-muted">{t("No free times in the next weeks.", "Walang bakanteng oras sa mga susunod na linggo.")}</p>
            : (
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {[...new Set(slots.map((s) => phDateKey(s.starts_at)))].map((k) => (
                  <div key={k}>
                    <p className="text-xs font-semibold text-muted">{phTime(slots.find((s) => phDateKey(s.starts_at) === k)!.starts_at, lang, { weekday: "long", day: "numeric", month: "short" })}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {slots.filter((s) => phDateKey(s.starts_at) === k).map((s) => (
                        <button key={s.starts_at} type="button" onClick={() => setPick(s.starts_at)}
                          className={cn("min-h-10 rounded-full border px-3 text-sm", pick === s.starts_at ? "border-lavender bg-lavender-strong text-white" : "border-line bg-white")}>
                          {phTime(s.starts_at, lang, { hour: "numeric", minute: "2-digit" })}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )
        )}
        {spec.needMessage && (
          <div><label className="label" htmlFor={`pm-${row.id}`}>{requireMsg ? t("Message to the parent (required)", "Mensahe sa magulang (kailangan)") : t("Message (optional)", "Mensahe (opsyonal)")}</label>
            <textarea id={`pm-${row.id}`} className="input min-h-20" maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} /></div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t("Close", "Isara")}</Button>
          <Button loading={busy} disabled={!ready} variant={spec.action === "cancel" || spec.action === "decline" ? "danger" : "primary"}
            onClick={async () => { setBusy(true); await onRun(spec.action, msg.trim() || undefined, startsAt); setBusy(false); }}>
            {t("Send", "Ipadala")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
