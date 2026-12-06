"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/ui";

/**
 * Finishes an admin invitation: the email link returns here with the new session in the
 * URL fragment. We store the session, clear the fragment, then continue to `next`.
 */
export function AcceptInvite() {
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    const raw = params.get("next") ?? "/";
    const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    if (hash.get("error_description")) { setError(hash.get("error_description")); return; }
    if (!access_token || !refresh_token) { setError("That link is invalid or has expired."); return; }
    createClient().auth.setSession({ access_token, refresh_token }).then(({ error }) => {
      if (error) setError("That link is invalid or has expired.");
      else window.location.assign(next);
    });
  }, [params]);
  if (error) {
    return (
      <div className="space-y-3">
        <h1 className="h2">We couldn&apos;t open that link</h1>
        <p className="text-sm text-muted">{error} Ask the LittleSteps team to send a new invitation, or reset your password if you already set one.</p>
        <div className="flex justify-center gap-2"><Link href="/forgot-password" className="btn-soft">Reset password</Link><Link href="/login" className="btn-primary">Log in</Link></div>
      </div>
    );
  }
  return <p className="flex items-center justify-center gap-2 text-sm text-muted"><Spinner />Setting up your account…</p>;
}
