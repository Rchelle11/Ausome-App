import { getSession } from "@/lib/session";
import { paymentProvider } from "@/lib/payments/paymongo";
import { PricingTable } from "@/components/billing/PricingTable";
import { PageHeader } from "@/components/ui/server";

export const metadata = { title: "Upgrade to Plus" };

export default async function UpgradePage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const { profile, appUser } = await getSession();
  const { checkout } = await searchParams;
  const lang = profile.language;
  const fil = lang === "fil";
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={fil ? "LittleSteps Plus" : "LittleSteps Plus"} emoji="⭐"
        subtitle={fil ? "Mas maraming profile ng anak at buong Parent Circle." : "More child profiles and full Parent Circle participation."} />
      {checkout === "cancelled" && <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">{fil ? "Kinansela ang checkout. Walang nasingil." : "Checkout was cancelled. You were not charged."}</p>}
      <PricingTable lang={lang} mode="upgrade" currentTier={appUser.subscription_tier} paymentsReady={paymentProvider.isConfigured()} />
    </div>
  );
}
