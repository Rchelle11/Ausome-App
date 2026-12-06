"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Minus } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { startCheckout } from "@/lib/actions/billing";
import { ALWAYS_FREE, COMPARISON, FREE_FEATURES, peso, PLUS_FEATURES, PRICES, YEARLY_MONTHLY_EQUIV, YEARLY_SAVINGS, type Cycle } from "@/lib/plans";
import { Badge, Button, useToast } from "@/components/ui";
import { cn } from "@/lib/utils";

/**
 * Free, Plus Monthly and Plus Yearly. Checkout is created on the server and Plus is only
 * switched on by PayMongo's verified webhook, never from this page.
 */
export function PricingTable({ lang, mode, currentTier = "free", currentCycle = null, paymentsReady = false }: {
  lang: Lang; mode: "public" | "upgrade"; currentTier?: string; currentCycle?: Cycle | null; paymentsReady?: boolean;
}) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const toast = useToast();
  const [cycle, setCycle] = useState<Cycle>(currentCycle ?? "yearly");
  const [busy, setBusy] = useState<Cycle | null>(null);
  const isPlus = currentTier === "plus";

  const checkout = async (c: Cycle) => {
    setBusy(c);
    const r = await startCheckout(c);
    if (!r.ok || !r.data) { setBusy(null); toast(r.ok ? "Error" : r.error, "error"); return; }
    window.location.assign(r.data.url);
  };

  const current = (c: "free" | Cycle) => mode === "upgrade" && (c === "free" ? !isPlus : isPlus && currentCycle === c);
  const currentBadge = <Badge tone="sage">✓ {t("Current plan", "Kasalukuyang plan")}</Badge>;

  const plusAction = (c: Cycle) => {
    if (mode === "public") return <Link href="/signup?next=%2Fbilling" className={cn("mt-4", c === "yearly" ? "btn-primary" : "btn-secondary")}>{t("Get Plus", "Kunin ang Plus")}</Link>;
    if (!paymentsReady) {
      return isPlus && current(c)
        ? <p className="mt-4 rounded-xl bg-lavender-soft p-3 text-center text-sm font-semibold">{t("You're on Plus", "Naka-Plus ka")}</p>
        : <p className="mt-4 rounded-xl bg-cream p-3 text-center text-sm font-semibold text-muted">{t("Online payment: Coming Soon", "Online na bayad: Malapit na")}</p>;
    }
    const label = isPlus ? t(`Renew: pay ${peso(PRICES[c])}`, `I-renew: magbayad ng ${peso(PRICES[c])}`) : t("Upgrade to Plus", "Mag-upgrade sa Plus");
    return <Button className="mt-4" variant={c === cycle ? "primary" : "secondary"} loading={busy === c} disabled={busy !== null} onClick={() => checkout(c)}>{label}</Button>;
  };

  return (
    <div className="space-y-5">
      <div className="mx-auto flex w-fit gap-1 rounded-full bg-white p-1 shadow-[var(--shadow-soft)]" role="radiogroup" aria-label={t("Billing period", "Panahon ng bayad")}>
        {(["monthly", "yearly"] as const).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={cycle === c} onClick={() => setCycle(c)}
            className={cn("min-h-11 rounded-full px-4 text-sm font-semibold", cycle === c ? "bg-lavender-strong text-white" : "text-ink")}>
            {c === "monthly" ? t("Monthly", "Buwanan") : t("Yearly", "Taunan")}
            {c === "yearly" && <span className={cn("ml-1.5 rounded-full px-2 py-0.5 text-[11px]", cycle === c ? "bg-white/25" : "bg-sage text-ink")}>{t("Best Value", "Pinakasulit")}</span>}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <section className={cn("card flex flex-col", current("free") && "ring-2 ring-sage")}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Free</h2>
            {current("free") && currentBadge}
          </div>
          <p className="mt-1 text-3xl font-bold">₱0</p>
          <p className="text-sm text-muted">{t("Forever", "Habambuhay")}</p>
          <ul className="mt-4 flex-1 space-y-2 text-sm">{FREE_FEATURES.map((f) => <li key={f.en} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#3f7a55]" aria-hidden />{f[lang]}</li>)}</ul>
          {mode === "public" ? <Link href="/signup" className="btn-secondary mt-4">{t("Start free", "Magsimula nang libre")}</Link>
            : !isPlus && <p className="mt-4 rounded-xl bg-sage p-3 text-center text-sm font-semibold">{t("You're on Free", "Naka-Free ka")}</p>}
        </section>

        {(["monthly", "yearly"] as const).map((c) => (
          <section key={c} className={cn("card flex flex-col transition", c === "yearly" && "bg-gradient-to-b from-lavender-soft to-white",
            current(c) ? "ring-2 ring-sage" : cycle === c ? "ring-2 ring-lavender" : "opacity-90")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">{c === "monthly" ? t("Plus Monthly", "Plus Buwanan") : t("Plus Yearly", "Plus Taunan")}</h2>
              {current(c) ? currentBadge : c === "yearly" && <Badge tone="pink">{t("BEST VALUE", "PINAKASULIT")}</Badge>}
            </div>
            <p className="mt-1 text-3xl font-bold">{peso(PRICES[c])}<span className="text-base font-medium text-muted"> / {c === "monthly" ? t("month", "buwan") : t("year", "taon")}</span></p>
            <p className="text-sm text-muted">{c === "monthly" ? t("Pay one month at a time", "Bayad kada buwan")
              : t(`About ${peso(YEARLY_MONTHLY_EQUIV)} a month · save ${peso(YEARLY_SAVINGS)}`, `Mga ${peso(YEARLY_MONTHLY_EQUIV)} kada buwan · tipid ${peso(YEARLY_SAVINGS)}`)}</p>
            <ul className="mt-4 flex-1 space-y-2 text-sm">
              {PLUS_FEATURES.map((f) => <li key={f.en} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-lavender-dark" aria-hidden />{f[lang]}</li>)}
              {c === "yearly" && <li className="flex gap-2 font-medium"><Check className="mt-0.5 h-4 w-4 shrink-0 text-lavender-dark" aria-hidden />{t("300 credits refreshed every month for 12 months", "300 credits na nire-refresh bawat buwan sa loob ng 12 buwan")}</li>}
            </ul>
            {plusAction(c)}
          </section>
        ))}
      </div>

      {mode === "upgrade" && !isPlus && paymentsReady && <p className="text-center text-xs text-muted">{t("GCash, Maya, card or GrabPay on PayMongo's secure page. LittleSteps never sees your card details. Plus switches on only after PayMongo confirms your payment.", "GCash, Maya, card o GrabPay sa secure na page ng PayMongo. Hindi nakikita ng LittleSteps ang detalye ng card mo. Bubukas lang ang Plus kapag kumpirmado ng PayMongo ang bayad.")}</p>}

      <section className="card overflow-x-auto p-0">
        <h2 className="h2 px-4 pt-4">{t("Compare plans", "Paghambingin ang mga plan")}</h2>
        <table className="mt-2 w-full min-w-[480px] text-sm">
          <thead>
            <tr className="border-b border-line text-left">
              <th className="p-3 font-semibold">Feature</th>
              <th className="p-3 text-center font-semibold">Free</th>
              <th className="bg-lavender-soft p-3 text-center font-semibold">Plus</th>
            </tr>
          </thead>
          <tbody>
            {COMPARISON.map(([label, free, plus]) => (
              <tr key={label.en} className="border-b border-line last:border-0">
                <td className="p-3">{label[lang]}</td>
                {[free, plus].map((v, i) => (
                  <td key={i} className={cn("p-3 text-center", i === 1 && "bg-lavender-soft/50")}>
                    {v === true ? <Check className="mx-auto h-4 w-4 text-[#3f7a55]" aria-label={t("Included", "Kasama")} />
                      : v === false ? <Minus className="mx-auto h-4 w-4 text-muted" aria-label={t("Not included", "Hindi kasama")} />
                      : v[lang]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <p className="rounded-2xl bg-sage p-3 text-center text-sm">{ALWAYS_FREE[lang]}</p>
      <p className="text-center text-xs text-muted">{t("Plus is prepaid and does not renew automatically. Cancelling keeps Plus until the end of the period you paid for; then your account returns to Free. AI Support Credits refresh on the 1st of each month and don't roll over. Prices in Philippine pesos.",
        "Prepaid ang Plus at hindi awtomatikong nagre-renew. Kapag kinansela, tuloy ang Plus hanggang matapos ang binayarang panahon; saka babalik sa Free. Nire-refresh ang AI Support Credits tuwing ika-1 ng buwan at hindi naiipon. Presyo sa piso.")}</p>
    </div>
  );
}
