import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const SECRET = "whsk_test_secret";
const body = JSON.stringify({
  data: { id: "evt_1", attributes: { type: "checkout_session.payment.paid", data: { id: "cs_abc",
    attributes: { payments: [{ id: "pay_1", attributes: { amount: 19900, status: "paid", source: { type: "gcash" } } }] } } } },
});
const sign = (t: number, raw: string, secret = SECRET) => createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex");
const headers = (v: string) => new Headers({ "paymongo-signature": v });

describe("PayMongo webhook verification", () => {
  beforeEach(() => { process.env.PAYMONGO_WEBHOOK_SECRET = SECRET; delete process.env.PAYMONGO_LIVE; });
  afterEach(() => { delete process.env.PAYMONGO_WEBHOOK_SECRET; });

  it("accepts a correctly signed test-mode event", async () => {
    const { paymongo } = await import("./paymongo");
    const t = Math.floor(Date.now() / 1000);
    const ev = await paymongo.verifyWebhook(body, headers(`t=${t},te=${sign(t, body)},li=`));
    expect(ev).toMatchObject({ kind: "paid", checkoutId: "cs_abc", amountCentavos: 19900, paymentId: "pay_1" });
  });

  it("rejects a wrong signature, a tampered body and an old timestamp", async () => {
    const { paymongo } = await import("./paymongo");
    const t = Math.floor(Date.now() / 1000);
    expect(await paymongo.verifyWebhook(body, headers(`t=${t},te=${sign(t, body, "other")}`))).toBeNull();
    expect(await paymongo.verifyWebhook(body.replace("19900", "100"), headers(`t=${t},te=${sign(t, body)}`))).toBeNull();
    const old = t - 3600;
    expect(await paymongo.verifyWebhook(body, headers(`t=${old},te=${sign(old, body)}`))).toBeNull();
    expect(await paymongo.verifyWebhook(body, new Headers())).toBeNull();
  });

  it("uses the live signature in live mode", async () => {
    process.env.PAYMONGO_LIVE = "true";
    const { paymongo } = await import("./paymongo");
    const t = Math.floor(Date.now() / 1000);
    expect(await paymongo.verifyWebhook(body, headers(`t=${t},te=${sign(t, body)},li=`))).toBeNull();
    expect(await paymongo.verifyWebhook(body, headers(`t=${t},te=,li=${sign(t, body)}`))).not.toBeNull();
  });
});

describe("plans", () => {
  it("yearly price matches the published monthly equivalent and savings", async () => {
    const { PRICES, YEARLY_MONTHLY_EQUIV, YEARLY_SAVINGS, peso } = await import("../plans");
    expect(peso(PRICES.monthly)).toBe("₱199");
    expect(peso(PRICES.yearly)).toBe("₱1,999");
    expect(peso(YEARLY_MONTHLY_EQUIV)).toBe("₱166.58");
    expect(peso(YEARLY_SAVINGS)).toBe("₱389");
  });
});
