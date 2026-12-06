"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { addBlockedDate, addBreak, deleteBlockedDate, deleteBreak, saveBookingSettings } from "@/lib/actions/booking";
import { WEEKDAYS } from "@/lib/specialists/text";
import { Button, useToast } from "@/components/ui";

type R = { ok: true } | { ok: false; error: string };
function useRun() {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<R>, ok?: string) => {
    setBusy(true); const r = await fn(); setBusy(false);
    if (!r.ok) { toast(r.error, "error"); return false; }
    if (ok) toast(ok); router.refresh(); return true;
  };
  return { busy, run };
}

export type BookingSettings = {
  enabled: boolean; slot_minutes: number; buffer_minutes: number; min_notice_hours: number; max_days_ahead: number;
  fee_in_person: number | null; fee_online: number | null; online_instructions: string | null; cancellation_policy: string | null;
};

export function BookingSettingsForm({ lang, initial, hasHours }: { lang: Lang; initial: BookingSettings | null; hasHours: boolean }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const { busy, run } = useRun();
  const v = initial;
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const n = (k: string) => (String(f.get(k) ?? "") === "" ? null : Number(f.get(k)));
      run(() => saveBookingSettings({
        enabled: f.get("enabled") === "on", slot_minutes: Number(f.get("slot_minutes")), buffer_minutes: Number(f.get("buffer_minutes")),
        min_notice_hours: Number(f.get("min_notice_hours")), max_days_ahead: Number(f.get("max_days_ahead")),
        fee_in_person: n("fee_in_person"), fee_online: n("fee_online"),
        online_instructions: String(f.get("online_instructions") ?? ""), cancellation_policy: String(f.get("cancellation_policy") ?? ""),
      }), t("Schedule saved", "Na-save ang schedule"));
    }}>
      <label className="flex min-h-11 items-center gap-3 rounded-2xl bg-lavender-soft/60 p-3 text-sm font-medium">
        <input type="checkbox" name="enabled" defaultChecked={v?.enabled ?? false} className="h-5 w-5 accent-[var(--color-lavender-strong)]" />
        {t("Let parents book free times online (you still confirm each booking)", "Payagan ang magulang na mag-book ng bakanteng oras (ikaw pa rin ang magkukumpirma)")}
      </label>
      {!hasHours && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t("Add your weekly hours below first — parents can only book inside them.", "Idagdag muna ang lingguhang oras sa ibaba — doon lang makakapag-book ang magulang.")}</p>}
      <div className="grid gap-3 sm:grid-cols-4">
        <div><label className="label" htmlFor="s-len">{t("Appointment length", "Haba ng appointment")}</label>
          <select id="s-len" name="slot_minutes" className="input" defaultValue={v?.slot_minutes ?? 60}>{[15, 20, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}</select></div>
        <div><label className="label" htmlFor="s-buf">{t("Break between", "Pagitan")}</label>
          <select id="s-buf" name="buffer_minutes" className="input" defaultValue={v?.buffer_minutes ?? 0}>{[0, 5, 10, 15, 30].map((m) => <option key={m} value={m}>{m} min</option>)}</select></div>
        <div><label className="label" htmlFor="s-not">{t("Minimum notice", "Pinakamaagang abiso")}</label>
          <select id="s-not" name="min_notice_hours" className="input" defaultValue={v?.min_notice_hours ?? 24}>{[0, 2, 12, 24, 48, 72, 168].map((h) => <option key={h} value={h}>{h} {t("hours", "oras")}</option>)}</select></div>
        <div><label className="label" htmlFor="s-max">{t("Book up to", "Puwedeng mag-book hanggang")}</label>
          <select id="s-max" name="max_days_ahead" className="input" defaultValue={v?.max_days_ahead ?? 60}>{[7, 14, 30, 60, 90, 180].map((d) => <option key={d} value={d}>{d} {t("days ahead", "araw")}</option>)}</select></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="s-fip">{t("Fee — in person (₱)", "Bayad — personal (₱)")}</label><input id="s-fip" name="fee_in_person" type="number" min={0} className="input" defaultValue={v?.fee_in_person ?? ""} /></div>
        <div><label className="label" htmlFor="s-fon">{t("Fee — online (₱)", "Bayad — online (₱)")}</label><input id="s-fon" name="fee_online" type="number" min={0} className="input" defaultValue={v?.fee_online ?? ""} /></div>
      </div>
      <p className="-mt-2 text-xs text-muted">{t("Fees are paid to your clinic as usual. LittleSteps does not collect payment for appointments.", "Sa clinic mo pa rin binabayaran ang bayad. Hindi kumukuha ng bayad ang LittleSteps para sa appointment.")}</p>
      <div><label className="label" htmlFor="s-onl">{t("Online consultation instructions (shared after you confirm)", "Instruksyon sa online (ibabahagi pagkatapos mong kumpirmahin)")}</label><textarea id="s-onl" name="online_instructions" className="input min-h-16" maxLength={500} defaultValue={v?.online_instructions ?? ""} /></div>
      <div><label className="label" htmlFor="s-pol">{t("Cancellation policy", "Patakaran sa pagkansela")}</label><textarea id="s-pol" name="cancellation_policy" className="input min-h-16" maxLength={1000} defaultValue={v?.cancellation_policy ?? ""} /></div>
      <Button type="submit" loading={busy}>{t("Save schedule", "I-save ang schedule")}</Button>
    </form>
  );
}

export function BreaksEditor({ lang, rows }: { lang: Lang; rows: { id: string; weekday: number | null; start_time: string; end_time: string; label: string | null }[] }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const { busy, run } = useRun();
  return (
    <div>
      {rows.length > 0 && <ul className="mb-3 divide-y divide-line text-sm">{rows.map((b) => (
        <li key={b.id} className="flex items-center justify-between gap-2 py-2">
          <span>{b.weekday == null ? t("Every day", "Araw-araw") : WEEKDAYS[b.weekday][lang]} · {b.start_time.slice(0, 5)}–{b.end_time.slice(0, 5)}{b.label ? ` · ${b.label}` : ""}</span>
          <button className="icon-btn h-10 w-10" aria-label={t("Remove", "Alisin")} onClick={() => run(() => deleteBreak(b.id))}><Trash2 className="h-4 w-4" /></button>
        </li>))}</ul>}
      <form className="grid gap-2 sm:grid-cols-[9rem_7rem_7rem_1fr_auto]" onSubmit={(e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget); const form = e.currentTarget;
        const wd = String(f.get("weekday"));
        run(() => addBreak({ weekday: wd === "" ? null : Number(wd), start_time: String(f.get("start")), end_time: String(f.get("end")), label: String(f.get("label") ?? "") }), t("Break added", "Naidagdag"))
          .then((ok) => ok && form.reset());
      }}>
        <select name="weekday" className="input" aria-label={t("Day", "Araw")} defaultValue=""><option value="">{t("Every day", "Araw-araw")}</option>{WEEKDAYS.map((d, i) => <option key={i} value={i}>{d[lang]}</option>)}</select>
        <input name="start" type="time" required className="input" aria-label={t("From", "Mula")} defaultValue="12:00" />
        <input name="end" type="time" required className="input" aria-label={t("To", "Hanggang")} defaultValue="13:00" />
        <input name="label" className="input" maxLength={60} placeholder={t("e.g. Lunch", "hal. Tanghalian")} aria-label={t("Label", "Label")} />
        <Button type="submit" variant="secondary" loading={busy}>{t("Add break", "Magdagdag")}</Button>
      </form>
    </div>
  );
}

export function BlockedDatesEditor({ lang, rows }: { lang: Lang; rows: { id: string; blocked_on: string; reason: string | null }[] }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const { busy, run } = useRun();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
  return (
    <div>
      {rows.length > 0 && <ul className="mb-3 divide-y divide-line text-sm">{rows.map((b) => (
        <li key={b.id} className="flex items-center justify-between gap-2 py-2">
          <span>{b.blocked_on}{b.reason ? ` · ${b.reason}` : ""}</span>
          <button className="icon-btn h-10 w-10" aria-label={t("Remove", "Alisin")} onClick={() => run(() => deleteBlockedDate(b.id))}><Trash2 className="h-4 w-4" /></button>
        </li>))}</ul>}
      <form className="grid gap-2 sm:grid-cols-[11rem_1fr_auto]" onSubmit={(e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget); const form = e.currentTarget;
        run(() => addBlockedDate({ blocked_on: String(f.get("day")), reason: String(f.get("reason") ?? "") }), t("Date blocked", "Na-block ang petsa")).then((ok) => ok && form.reset());
      }}>
        <input name="day" type="date" min={today} required className="input" aria-label={t("Date", "Petsa")} />
        <input name="reason" className="input" maxLength={120} placeholder={t("e.g. Holiday, conference", "hal. Holiday, kumperensya")} aria-label={t("Reason", "Dahilan")} />
        <Button type="submit" variant="secondary" loading={busy}>{t("Block date", "I-block")}</Button>
      </form>
      <p className="mt-2 text-xs text-muted">{t("Blocking a date hides its free times. Existing bookings on that date are not cancelled automatically.", "Itinatago ang bakanteng oras sa petsang iyon. Hindi awtomatikong nakakansela ang mga booking doon.")}</p>
    </div>
  );
}
