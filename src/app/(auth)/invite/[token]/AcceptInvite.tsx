"use client";

import { useState } from "react";
import { acceptInvitation } from "@/lib/actions/children";
import { Alert } from "@/components/ui";

export function AcceptInvite({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      {error && <Alert tone="danger">{error}</Alert>}
      <button className="btn-primary w-full" disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        const r = await acceptInvitation(token);
        if (r.ok) window.location.href = "/dashboard";
        else { setError(r.error.includes("email") ? "This invitation was sent to a different email address." : r.error); setBusy(false); }
      }}>{busy ? "Accepting…" : "Accept invitation"}</button>
    </div>
  );
}
