import { NextResponse } from "next/server";
import { paymentProvider } from "@/lib/payments/paymongo";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PayMongo webhook. Plus is unlocked only here, never from the browser:
 *  1. the signature is verified with PAYMONGO_WEBHOOK_SECRET,
 *  2. the checkout is re-read from PayMongo with the secret key,
 *  3. the database checks the amount against the stored price and is idempotent per event.
 */
export async function POST(req: Request) {
  const admin = createAdminClient();
  if (!paymentProvider.isConfigured() || !admin) return NextResponse.json({ error: "not_configured" }, { status: 503 });

  const raw = await req.text();
  if (raw.length > 200_000) return NextResponse.json({ error: "too_large" }, { status: 413 });
  let event;
  try { event = await paymentProvider.verifyWebhook(raw, req.headers); } catch { event = null; }
  if (!event) return NextResponse.json({ error: "invalid_signature" }, { status: 401 });

  if (event.kind === "paid") {
    const confirmed = await paymentProvider.confirmPaid(event.checkoutId);
    if (!confirmed?.paid) return NextResponse.json({ error: "not_paid" }, { status: 409 });
    const { data, error } = await admin.rpc("confirm_plus_payment", {
      p_event_id: event.eventId, p_event_type: event.eventType, p_checkout: event.checkoutId,
      p_amount_centavos: confirmed.amountCentavos, p_provider_payment: confirmed.paymentId, p_method: confirmed.method,
    });
    if (error) return NextResponse.json({ error: "db_error" }, { status: 500 });
    return NextResponse.json({ ok: true, result: data });
  }
  if (event.kind === "failed") {
    const { error } = await admin.rpc("mark_checkout_failed", { p_event_id: event.eventId, p_event_type: event.eventType, p_checkout: event.checkoutId });
    if (error) return NextResponse.json({ error: "db_error" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
