"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { paymentProvider } from "@/lib/payments/paymongo";
import { siteUrl } from "@/lib/env";
import type { ActionResult } from "./records";

async function ctx() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("parent_profiles").select("language").eq("user_id", user.id).maybeSingle();
  return { supabase, user, fil: data?.language === "fil" };
}

function friendly(message: string, fil: boolean) {
  const m: [RegExp, string, string][] = [
    [/NOT_CONFIGURED/, "Online payment isn't switched on yet. Please check back soon.", "Hindi pa bukas ang online na pagbabayad. Bumalik ulit sa lalong madaling panahon."],
    [/TOO_MANY_CHECKOUTS/, "You started several checkouts. Please wait a little before trying again.", "Marami ka nang sinimulang checkout. Maghintay muna bago subukan ulit."],
    [/NO_ACTIVE_SUBSCRIPTION/, "You don't have an active Plus plan.", "Wala kang aktibong Plus plan."],
    [/PAYMENT_PROVIDER_ERROR/, "We couldn't reach the payment service. Nothing was charged. Please try again.", "Hindi maabot ang payment service. Walang nasingil. Subukan ulit."],
  ];
  for (const [re, e, f] of m) if (re.test(message)) return fil ? f : e;
  return fil ? "May nangyaring mali. Subukan ulit." : "Something went wrong. Please try again.";
}

/** Starts a PayMongo checkout. Plus is unlocked later by the verified webhook, never here. */
export async function startCheckout(cycle: "monthly" | "yearly"): Promise<ActionResult<{ url: string }>> {
  const c = await ctx(); if (!c) return { ok: false, error: "Please sign in again." };
  if (cycle !== "monthly" && cycle !== "yearly") return { ok: false, error: "Invalid plan" };
  // Plus is a parent subscription; professionals are never charged.
  const { data: me } = await c.supabase.from("users").select("app_role").eq("id", c.user.id).maybeSingle();
  if (me?.app_role !== "parent" && me?.app_role !== "therapist") return { ok: false, error: c.fil ? "Para sa parent accounts lang ang Plus. Libre ang LittleSteps para sa mga propesyonal." : "Plus is for parent accounts. LittleSteps is free for professionals." };
  if (!paymentProvider.isConfigured()) return { ok: false, error: friendly("NOT_CONFIGURED", c.fil) };
  const { data, error } = await c.supabase.rpc("start_plus_checkout", { p_cycle: cycle }).single();
  if (error || !data) return { ok: false, error: friendly(error?.message ?? "", c.fil) };
  const row = data as { payment_id: string; amount_centavos: number };
  try {
    const checkout = await paymentProvider.createCheckout({
      referenceId: row.payment_id, amountCentavos: row.amount_centavos, cycle, email: c.user.email ?? "",
      successUrl: `${siteUrl}/billing?checkout=done`, cancelUrl: `${siteUrl}/billing?checkout=cancelled`,
    });
    const { error: refErr } = await c.supabase.rpc("set_checkout_reference", { p_payment: row.payment_id, p_checkout: checkout.checkoutId });
    if (refErr) return { ok: false, error: friendly(refErr.message, c.fil) };
    return { ok: true, data: { url: checkout.url } };
  } catch (e) {
    return { ok: false, error: friendly(e instanceof Error ? e.message : "", c.fil) };
  }
}

export async function setCancelAtPeriodEnd(cancel: boolean): Promise<ActionResult> {
  const c = await ctx(); if (!c) return { ok: false, error: "Please sign in again." };
  const { error } = await c.supabase.rpc("cancel_my_subscription", { p_cancel: cancel });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/billing");
  return { ok: true };
}
