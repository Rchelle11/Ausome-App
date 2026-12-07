import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";

/**
 * Service-role client for trusted server code only (payment webhooks, scheduled jobs).
 * Returns null until a service key is set. LITTLESTEPS_SERVICE_KEY (set by hand) wins over
 * SUPABASE_SERVICE_ROLE_KEY (managed by the Vercel integration). Never import from client code.
 */
export function createAdminClient() {
  const key = process.env.LITTLESTEPS_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !key) return null;
  return createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
