"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const phoneRe = /^\+?[0-9][0-9 ()-]{6,19}$/;
const schema = z.object({
  display_name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(72),
  phone: z.string().trim().max(40).refine((v) => v === "" || phoneRe.test(v)),
});

// Simple per-instance throttle: at most 5 sign-ups per address per 10 minutes.
const recent = new Map<string, number[]>();
function throttled(key: string) {
  const now = Date.now();
  const list = (recent.get(key) ?? []).filter((t) => now - t < 10 * 60_000);
  list.push(now);
  recent.set(key, list);
  if (recent.size > 5000) recent.clear();
  return list.length > 5;
}

/**
 * Parent sign-up without the email confirmation step: the account is created already confirmed
 * and the parent is signed in at once. Professionals still confirm their email (they sign up
 * through the normal flow), and the database still sets the role from account_type.
 */
export async function registerParent(input: { display_name: string; email: string; password: string; phone: string }) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Please check the details you entered." };
  const v = parsed.data;

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (throttled(ip)) return { ok: false as const, error: "Too many sign-ups from this connection. Please try again in a few minutes." };

  const svc = createAdminClient();
  if (!svc) return { ok: false as const, error: "Sign-up is not available right now. Please try again later." };

  const meta: Record<string, string> = { account_type: "parent", display_name: v.display_name };
  if (v.phone) meta.phone = v.phone;
  const { error } = await svc.auth.admin.createUser({ email: v.email, password: v.password, email_confirm: true, user_metadata: meta });
  if (error) {
    if (/already (been )?registered|already exists/i.test(error.message)) {
      return { ok: false as const, error: "An account with this email already exists. Please log in instead." };
    }
    console.error("parent sign-up failed:", error.status, error.message);
    if (error.status === 401 || error.status === 403) return { ok: false as const, error: "Sign-up is temporarily unavailable because of a server setting. Please try again later." };
    return { ok: false as const, error: "We could not create your account. Please try again." };
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: v.email, password: v.password });
  if (signInError) return { ok: true as const, signedIn: false };
  return { ok: true as const, signedIn: true };
}

/**
 * Sets the signed-in person's password on the server, using the session held in cookies. Used
 * after an invitation or a reset link, where the browser's own copy of the session can be lost
 * (for example when another account is signed in in the same browser).
 */
export async function setOwnPassword(password: string) {
  const p = z.string().min(8).max(72).safeParse(password);
  if (!p.success) return { ok: false as const, error: "Use 8 to 72 characters." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "This link has expired or was already used. Ask the LittleSteps team for a new invitation, or use Forgot password." };
  const { error } = await supabase.auth.updateUser({ password: p.data });
  if (error) {
    if (/different from the old|same/i.test(error.message)) return { ok: false as const, error: "Choose a password you haven't used before." };
    console.error("set password failed:", error.status, error.message);
    return { ok: false as const, error: "We couldn't save your password. Please try again." };
  }
  return { ok: true as const };
}
