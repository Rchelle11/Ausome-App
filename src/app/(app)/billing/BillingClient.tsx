"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import { setCancelAtPeriodEnd } from "@/lib/actions/billing";
import { Button, Spinner, useToast } from "@/components/ui";

/** After PayMongo redirects back, wait for the server webhook. The page never unlocks Plus itself. */
export function CheckoutPending({ lang, isPlus }: { lang: Lang; isPlus: boolean }) {
  const router = useRouter();
  const fil = lang === "fil";
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (isPlus || tries >= 10) return;
    const id = setTimeout(() => { setTries((n) => n + 1); router.refresh(); }, 3000);
    return () => clearTimeout(id);
  }, [isPlus, tries, router]);
  if (isPlus) return <p className="rounded-2xl bg-sage/60 p-3 text-sm">{fil ? "Salamat! Aktibo na ang Plus mo. 💜" : "Thank you! Your Plus plan is active. 💜"}</p>;
  return (
    <p className="flex items-center gap-2 rounded-2xl bg-sky/60 p-3 text-sm">
      {tries < 10 && <Spinner />}
      {tries < 10
        ? (fil ? "Kinukumpirma namin ang bayad mo sa PayMongo…" : "We're confirming your payment with PayMongo…")
        : (fil ? "Hindi pa namin natatanggap ang kumpirmasyon. Kung nabayaran mo na, lalabas ito rito sa loob ng ilang minuto." : "We haven't received the confirmation yet. If you paid, it will appear here within a few minutes.")}
    </p>
  );
}

export function CancelToggle({ lang, cancelling }: { lang: Lang; cancelling: boolean }) {
  const fil = lang === "fil";
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button variant="ghost" loading={busy} onClick={async () => {
      if (!cancelling && !confirm(fil ? "Kanselahin ang Plus? Mananatili ito hanggang matapos ang bayad na panahon, at hindi ka na namin paaalalahanan na mag-renew." : "Cancel Plus? It stays active until the end of the paid period, and we'll stop renewal reminders.")) return;
      setBusy(true); const r = await setCancelAtPeriodEnd(!cancelling); setBusy(false);
      if (!r.ok) toast(r.error, "error"); else { toast(fil ? "Na-update" : "Updated"); router.refresh(); }
    }}>{cancelling ? (fil ? "Ituloy ang Plus" : "Keep Plus") : (fil ? "Kanselahin ang Plus" : "Cancel Plus")}</Button>
  );
}
