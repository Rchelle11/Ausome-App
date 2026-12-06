"use client";

import Link from "next/link";
import { useState } from "react";
import { Check } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { startCheckout } from "@/lib/actions/billing";
import { ALWAYS_FREE, FREE_FEATURES, peso, PLUS_FEATURES, PRICES, YEARLY_MONTHLY_EQUIV, YEARLY_SAVINGS, type Cycle } from "@/lib/plans";
import { Badge, Button, useToast } from "@/components/ui";
import { cn } from "@/lib/utils";

export function PricingTable({ lang, mode, currentTier = "free", paymentsReady = false }: {
  lang: Lang; mode: "public" | "upgrade"; currentTier?: string; paymentsReady?: boolean;
}) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const toast = useToast();
  const [cycle, setCycle] = useState<Cycle>("yearly");
  const [busy, setBusy] = useState(false);
  const isPlus = currentTier === "plus";

  const checkout = async () => {
    setBusy(true);
    const r = await startCheckout(cycle);
    if (!r.ok || !r.data) { setBusy(false); toast(r.ok ? "Error" : r.error, "error"); return; }
    window.location.assign(r.data.url);
  };

  return (
    <div className="space-y-4">
      <div className="mx-auto flex w-fit gap-1 rounded-full bg-white p-1 shadow-[var(--shadow-soft)]" role="radiogroup" aria-label={t("Billing period", "Panahon ng bayad")}>
        {(["monthly", "yearly"] as const).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={cycle === c} onClick={() => setCycle(c)}
            className={cn("min-h-11 rounded-full px-4 text-sm font-semibold", cycle === c ? "bg-lavender-strong text-white" : "text-ink")}>
            {c === "monthly" ? t("Monthly", "Buwanan") : t("Yearly", "Taunan")}
            {c === "yearly" && <span className={cn("ml-1.5 rounded-full px-2 py-0.5 text-[11px]", cycle === c ? "bg-white/25" : "bg-sage text-ink")}>{t("Best Value", "Pinakasulit")}</span>}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className={cn("card flex flex-col", mode === "upgrade" && !isPlus && "ring-2 ring-sage")}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Free</h2>
            {mode === "upgrade" && !isPlus && <Badge tone="sage">✓ {t("Current plan", "Kasalukuyang plan")}</Badge>}
          </div>
          <p className="mt-1 text-3xl font-bold">₱0</p>
          <p className="text-sm text-muted">{t("Forever", "Habambuhay")}</p>
          <ul className="mt-4 flex-1 space-y-2 text-sm">{FREE_FEATURES.map((f) => <li key={f.en} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#3f7a55]" aria-hidden />{f[lang]}</li>)}</ul>
          {mode === "public" ? <Link href="/signup" className="btn-secondary mt-4">{t("Start free", "Magsimula nang libre")}</Link>
            : !isPlus && <p className="mt-4 rounded-xl bg-sage/40 p-3 text-center text-sm font-semibold">{t("You're on Free", "Naka-Free ka")}</p>}
        </section>

        <section className="card flex flex-col ring-2 ring-lavender">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Plus</h2>
            {mode === "upgrade" && isPlus ? <Badge tone="lavender">✓ {t("Current plan", "Kasalukuyang plan")}</Badge>
              : cycle === "yearly" && <Badge tone="sage">{t("Best Value", "Pinakasulit")}</Badge>}
          </div>
          {cycle === "monthly" ? (
            <><p className="mt-1 text-3xl font-bold">{peso(PRICES.monthly)}<span className="text-base font-medium text-muted"> / {t("month", "buwan")}</span></p>
              <p className="text-sm text-muted">{t("Pay one month at a time", "Bayad kada buwan")}</p></>
          ) : (
            <><p className="mt-1 text-3xl font-bold">{peso(PRICES.yearly)}<span className="text-base font-medium text-muted"> / {t("year", "taon")}</span></p>
              <p className="text-sm text-muted">{t(`About ${peso(YEARLY_MONTHLY_EQUIV)} a month · save ${peso(YEARLY_SAVINGS)}`, `Mga ${peso(YEARLY_MONTHLY_EQUIV)} kada buwan · tipid ${peso(YEARLY_SAVINGS)}`)}</p></>
          )}
          <ul className="mt-4 flex-1 space-y-2 text-sm">{PLUS_FEATURES.map((f) => <li key={f.en} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-lavender-dark" aria-hidden />{f[lang]}</li>)}</ul>
          {mode === "public" ? <Link href="/signup?next=%2Fupgrade" className="btn-primary mt-4">{t("Get Plus", "Kunin ang Plus")}</Link>
            : isPlus ? (paymentsReady ? <Button variant="secondary" className="mt-4" loading={busy} onClick={checkout}>{t(`Renew: pay ${peso(PRICES[cycle])}`, `I-renew: magbayad ng ${peso(PRICES[cycle])}`)}</Button>
              : <p className="mt-4 rounded-xl bg-lavender-soft p-3 text-center text-sm font-semibold">{t("You're on Plus", "Naka-Plus ka")}</p>)
            : paymentsReady ? <Button className="mt-4" loading={busy} onClick={checkout}>{t(`Pay ${peso(PRICES[cycle])} with PayMongo`, `Magbayad ng ${peso(PRICES[cycle])} gamit ang PayMongo`)}</Button>
            : <p className="mt-4 rounded-xl bg-amber-50 p-3 text-center text-sm text-amber-900">{t("Online payment is not switched on yet. Please check back soon.", "Hindi pa bukas ang online na pagbabayad. Bumalik ulit sa lalong madaling panahon.")}</p>}
          {mode === "upgrade" && !isPlus && paymentsReady && <p className="mt-2 text-center text-xs text-muted">{t("GCash, Maya, card or GrabPay on PayMongo's secure page. LittleSteps never sees your card details.", "GCash, Maya, card o GrabPay sa secure na page ng PayMongo. Hindi nakikita ng LittleSteps ang detalye ng card mo.")}</p>}
        </section>
      </div>
      <p className="rounded-2xl bg-sage/50 p-3 text-center text-sm">{ALWAYS_FREE[lang]}</p>
      <p className="text-center text-xs text-muted">{t("Plus is prepaid and does not renew automatically. We remind you a few days before it ends. Prices in Philippine pesos.", "Prepaid ang Plus at hindi awtomatikong nagre-renew. Paaalalahanan ka namin ilang araw bago ito matapos. Presyo sa piso.")}</p>
    </div>
  );
}
