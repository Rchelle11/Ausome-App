import "server-only";
import type { Cycle } from "@/lib/plans";

/** A verified event from the payment provider. Produced only after signature checks. */
export type PaymentEvent =
  | { kind: "paid"; eventId: string; eventType: string; checkoutId: string; amountCentavos: number; paymentId: string; method: string }
  | { kind: "failed"; eventId: string; eventType: string; checkoutId: string }
  | { kind: "ignored"; eventId: string; eventType: string };

export interface PaymentProvider {
  readonly name: string;
  /** False until the provider's keys are set in the environment. */
  isConfigured(): boolean;
  createCheckout(input: {
    referenceId: string; amountCentavos: number; cycle: Cycle; email: string; successUrl: string; cancelUrl: string;
  }): Promise<{ checkoutId: string; url: string }>;
  /** Verifies the webhook signature and returns the event, or null if it is not authentic. */
  verifyWebhook(rawBody: string, headers: Headers): Promise<PaymentEvent | null>;
  /** Re-reads a paid checkout from the provider so the webhook body is never trusted alone. */
  confirmPaid(checkoutId: string): Promise<{ paid: boolean; amountCentavos: number; paymentId: string; method: string } | null>;
}
