import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentProvider } from "./provider";

const API = "https://api.paymongo.com/v1";
const TOLERANCE_SECONDS = 5 * 60;

function auth() {
  return "Basic " + Buffer.from(`${process.env.PAYMONGO_SECRET_KEY ?? ""}:`).toString("base64");
}

function safeEqualHex(a: string, b: string) {
  const x = Buffer.from(a, "hex"), y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

type Attrs = Record<string, unknown>;
const obj = (v: unknown): Attrs => (v && typeof v === "object" ? (v as Attrs) : {});

export const paymongo: PaymentProvider = {
  name: "paymongo",

  isConfigured() {
    return Boolean(process.env.PAYMONGO_SECRET_KEY && process.env.PAYMONGO_WEBHOOK_SECRET && (process.env.LITTLESTEPS_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY));
  },

  async createCheckout({ referenceId, amountCentavos, cycle, email, successUrl, cancelUrl }) {
    const res = await fetch(`${API}/checkout_sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: auth() },
      body: JSON.stringify({
        data: {
          attributes: {
            billing: { email },
            send_email_receipt: true,
            show_description: true,
            show_line_items: true,
            description: cycle === "yearly" ? "LittleSteps Plus — 1 year" : "LittleSteps Plus — 1 month",
            line_items: [{ currency: "PHP", amount: amountCentavos, name: cycle === "yearly" ? "LittleSteps Plus (yearly)" : "LittleSteps Plus (monthly)", quantity: 1 }],
            payment_method_types: ["gcash", "paymaya", "card", "grab_pay"],
            reference_number: referenceId,
            success_url: successUrl,
            cancel_url: cancelUrl,
            metadata: { payment_record_id: referenceId, cycle },
          },
        },
      }),
      cache: "no-store",
    });
    const json = obj(await res.json().catch(() => ({})));
    const data = obj(json.data);
    const url = obj(data.attributes).checkout_url;
    if (!res.ok || typeof data.id !== "string" || typeof url !== "string") throw new Error("PAYMENT_PROVIDER_ERROR");
    return { checkoutId: data.id, url };
  },

  async verifyWebhook(rawBody, headers) {
    const secret = process.env.PAYMONGO_WEBHOOK_SECRET;
    const header = headers.get("paymongo-signature");
    if (!secret || !header) return null;
    const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2) as [string, string]));
    const t = parts.t;
    if (!t || !/^\d+$/.test(t) || Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE_SECONDS) return null;
    const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
    const live = process.env.PAYMONGO_LIVE === "true";
    const given = live ? parts.li : parts.te;
    if (!given || !safeEqualHex(expected, given)) return null;

    const body = obj(JSON.parse(rawBody));
    const event = obj(body.data);
    const eventId = String(event.id ?? "");
    const ea = obj(event.attributes);
    const eventType = String(ea.type ?? "");
    const resource = obj(ea.data);
    if (!eventId) return null;
    if (eventType === "checkout_session.payment.paid") {
      const ra = obj(resource.attributes);
      const payment = obj((ra.payments as unknown[] | undefined)?.[0]);
      const pa = obj(payment.attributes);
      return {
        kind: "paid", eventId, eventType, checkoutId: String(resource.id ?? ""),
        amountCentavos: Number(pa.amount ?? 0), paymentId: String(payment.id ?? ""), method: String(obj(pa.source).type ?? ra.payment_method_used ?? ""),
      };
    }
    if (eventType === "payment.failed") {
      const pa = obj(resource.attributes);
      const checkoutId = String(obj(pa.metadata).checkout_session_id ?? "");
      return checkoutId ? { kind: "failed", eventId, eventType, checkoutId } : { kind: "ignored", eventId, eventType };
    }
    return { kind: "ignored", eventId, eventType };
  },

  async confirmPaid(checkoutId) {
    if (!/^cs_[A-Za-z0-9]+$/.test(checkoutId)) return null;
    const res = await fetch(`${API}/checkout_sessions/${checkoutId}`, { headers: { Accept: "application/json", Authorization: auth() }, cache: "no-store" });
    if (!res.ok) return null;
    const data = obj(obj(await res.json()).data);
    const ra = obj(data.attributes);
    const paid = ((ra.payments as unknown[] | undefined) ?? []).map(obj).find((p) => obj(p.attributes).status === "paid");
    if (!paid) return { paid: false, amountCentavos: 0, paymentId: "", method: "" };
    const pa = obj(paid.attributes);
    return { paid: true, amountCentavos: Number(pa.amount ?? 0), paymentId: String(paid.id ?? ""), method: String(obj(pa.source).type ?? ra.payment_method_used ?? "") };
  },
};

/** The active provider. Swap here to add another provider behind the same interface. */
export const paymentProvider: PaymentProvider = paymongo;
