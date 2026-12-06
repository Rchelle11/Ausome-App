import { getPlan, getSession } from "@/lib/session";
import { CHILD_LIMIT, peso, type Cycle } from "@/lib/plans";
import { Badge, EmptyState } from "@/components/ui";
import { PageHeader } from "@/components/ui/server";
import { CancelToggle, CheckoutPending } from "./BillingClient";
import { PricingTable } from "@/components/billing/PricingTable";
import { paymentProvider } from "@/lib/payments/paymongo";

export const metadata = { title: "Billing" };

const fmt = (iso: string, fil: boolean) => new Intl.DateTimeFormat(fil ? "fil-PH" : "en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "long", day: "numeric" }).format(new Date(iso));

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const { supabase, profile, user } = await getSession();
  const { checkout } = await searchParams;
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  // Effective plan: Plus ends at the exact end of the paid period, even before the daily job runs.
  const tier = (await getPlan()).plus ? "plus" : "free";

  const [{ data: sub }, { data: payments }, { count: kids }] = await Promise.all([
    supabase.from("subscriptions").select("billing_cycle,status,current_period_start,current_period_end,cancel_at_period_end").eq("user_id", user.id).maybeSingle(),
    supabase.from("payment_records").select("id,billing_cycle,amount_centavos,status,payment_method,paid_at,created_at,period_start,period_end").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("child_profiles").select("id", { count: "exact", head: true }).eq("owner_id", user.id).eq("archived", false).eq("is_demo", false),
  ]);
  const { data: credits } = await supabase.rpc("my_ai_credits");
  const cr = credits as { allowance: number; used: number; remaining: number; resets_on: string } | null;
  const active = sub && sub.status === "active" && Date.parse(sub.current_period_end) > Date.now();
  const STATUS: Record<string, { en: string; fil: string; tone: "sage" | "amber" | "gray" | "red" }> = {
    paid: { en: "Paid", fil: "Bayad na", tone: "sage" }, pending: { en: "Not completed", fil: "Hindi natapos", tone: "amber" },
    failed: { en: "Failed", fil: "Pumalya", tone: "red" }, expired: { en: "Not completed", fil: "Hindi natapos", tone: "gray" }, refunded: { en: "Refunded", fil: "Na-refund", tone: "gray" },
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={t("Plan and billing", "Plan at bayad")} emoji="💳"
        subtitle={t("Your plan, what Plus adds, and your payments.", "Ang plan mo, ang dagdag ng Plus, at ang mga bayad mo.")} />
      {checkout === "done" && <CheckoutPending lang={lang} isPlus={tier === "plus"} />}
      {checkout === "cancelled" && <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">{t("Checkout was cancelled. You were not charged.", "Kinansela ang checkout. Walang nasingil.")}</p>}

      <PricingTable lang={lang} mode="upgrade" currentTier={tier} currentCycle={active && sub ? (sub.billing_cycle as Cycle) : null} paymentsReady={paymentProvider.isConfigured()} />

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm text-muted">{t("Your plan", "Plan mo")}</p>
            <p className="text-2xl font-bold">{tier === "plus" ? "Plus" : "Free"}</p>
          </div>
          <Badge tone={tier === "plus" ? "lavender" : "sage"}>{tier === "plus" ? "⭐ Plus" : t("Current plan", "Kasalukuyang plan")}</Badge>
        </div>
        <p className="text-sm">{t(`Child profiles: ${kids ?? 0} of ${CHILD_LIMIT[tier]}`, `Profile ng anak: ${kids ?? 0} sa ${CHILD_LIMIT[tier]}`)}</p>
        {cr && <p className="text-sm">{t(`AI Support Credits: ${cr.remaining} of ${cr.allowance} left this month (refresh ${fmt(`${cr.resets_on}T00:00:00+08:00`, fil)})`, `AI Support Credits: ${cr.remaining} sa ${cr.allowance} ang natitira ngayong buwan (refresh ${fmt(`${cr.resets_on}T00:00:00+08:00`, fil)})`)}</p>}
        <p className="text-sm">{t("Status", "Status")}: {active && sub ? (sub.cancel_at_period_end ? t("Active, cancelled (Plus stays on until the end date)", "Aktibo, kinansela (tuloy ang Plus hanggang sa petsa ng pagtatapos)") : t("Active", "Aktibo")) : tier === "plus" ? t("Active", "Aktibo") : t("Free plan", "Free plan")}</p>
        {active && sub && (
          <div className="space-y-2 rounded-2xl bg-lavender-soft/60 p-3 text-sm">
            <p>{sub.billing_cycle === "yearly" ? t("Yearly", "Taunan") : t("Monthly", "Buwanan")} · {sub.cancel_at_period_end
              ? t(`Ends on ${fmt(sub.current_period_end, fil)}`, `Matatapos sa ${fmt(sub.current_period_end, fil)}`)
              : t(`Renewal date: ${fmt(sub.current_period_end, fil)}`, `Petsa ng renewal: ${fmt(sub.current_period_end, fil)}`)}</p>
            <p className="text-xs text-muted">{t("Plus is prepaid. To keep it, renew before this date — we'll remind you 3 days before.", "Prepaid ang Plus. I-renew bago ang petsang ito — paaalalahanan ka namin 3 araw bago.")}</p>
            <div className="flex flex-wrap gap-2">
              <CancelToggle lang={lang} cancelling={sub.cancel_at_period_end} />
            </div>
          </div>
        )}
        {tier === "plus" && !active && <p className="text-xs text-muted">{t("Plus was given to your account by the LittleSteps team.", "Ibinigay ng LittleSteps team ang Plus sa account mo.")}</p>}
        <p className="text-xs text-muted">{t("If you go back to Free, nothing is deleted: your children, records, appointments and messages stay. New bookings, new messages to professionals, Parent Circle and extra child profiles need Plus.", "Kapag bumalik ka sa Free, walang mabubura: mananatili ang mga anak, records, appointment at mensahe mo. Kailangan ng Plus para sa bagong booking, bagong mensahe sa propesyonal, Parent Circle at dagdag na profile ng anak.")}</p>
      </section>

      <section className="card">
        <h2 className="h2 mb-3">{t("Payment history", "Kasaysayan ng bayad")}</h2>
        {!payments?.length ? <EmptyState title={t("No payments yet", "Wala pang bayad")} /> : (
          <ul className="divide-y divide-line text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">Plus {p.billing_cycle === "yearly" ? t("(yearly)", "(taunan)") : t("(monthly)", "(buwanan)")} · {peso(p.amount_centavos)}</span>
                  <span className="block text-xs text-muted">{fmt(p.paid_at ?? p.created_at, fil)}{p.payment_method ? ` · ${p.payment_method}` : ""}{p.period_end ? ` · ${t("covers until", "hanggang")} ${fmt(p.period_end, fil)}` : ""}</span>
                </span>
                <Badge tone={STATUS[p.status]?.tone ?? "gray"}>{STATUS[p.status]?.[lang] ?? p.status}</Badge>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted">{t("Payments are processed by PayMongo. LittleSteps never stores card numbers. For billing questions, contact support.", "Pinoproseso ng PayMongo ang bayad. Hindi nag-iimbak ang LittleSteps ng numero ng card. Para sa tanong sa bayad, kontakin ang support.")}</p>
      </section>
    </div>
  );
}
