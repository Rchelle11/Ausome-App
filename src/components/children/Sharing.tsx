"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, UserPlus } from "lucide-react";
import { inviteCaregiver, revokeCaregiver } from "@/lib/actions/children";
import { Alert, Badge, ConfirmButton, Spinner, useToast } from "@/components/ui";
import { formatDate, humanize } from "@/lib/utils";

const AREAS = [
  ["profile", "Profile & preferences"], ["milestones", "Milestones"], ["communication", "Communication"], ["sensory", "Sensory"],
  ["feeding", "Feeding"], ["behavior", "Behavior / CalmSteps"], ["emotions", "Emotions"], ["routines", "Routines"],
  ["activities", "Activities"], ["daily_living", "Daily living"], ["sleep", "Sleep"], ["health", "Health & medical"],
  ["therapy", "Therapy"], ["journal", "Journal"], ["media", "Photos & files"], ["reports", "Reports"], ["assistant", "AI assistant"],
];

type Perm = { id: string; invited_email: string; role: string; permission_level: string; areas: string[] | null; status: string; invite_token: string; expires_at: string | null; accepted_at: string | null };

export function Sharing({ childId, perms, origin }: { childId: string; perms: Perm[]; origin: string }) {
  const router = useRouter();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("caregiver");
  const [level, setLevel] = useState("view");
  const [all, setAll] = useState(true);
  const [areas, setAreas] = useState<string[]>(["profile"]);
  const [days, setDays] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <Alert>Invite co-parents, caregivers or therapists. They must sign in with the invited email. You can limit what they see and revoke access at any time. Every change is logged.</Alert>
      <form className="card space-y-4" onSubmit={async (e) => {
        e.preventDefault(); setError(null); setLink(null); setBusy(true);
        const r = await inviteCaregiver(childId, { email, role: role as never, permission_level: level as never, areas: all ? null : areas, expires_days: days });
        setBusy(false);
        if (!r.ok) return setError(r.error);
        setLink(r.data!.link); setEmail(""); router.refresh();
      }}>
        <h3 className="font-semibold">Invite someone</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="inv-email">Email</label><input id="inv-email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div><label className="label" htmlFor="inv-role">Role</label>
            <select id="inv-role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="co_parent">Co-parent</option><option value="caregiver">Caregiver</option><option value="therapist">Therapist</option><option value="support">LittleSteps support (temporary)</option>
            </select></div>
          <div><label className="label" htmlFor="inv-level">Permission</label>
            <select id="inv-level" className="input" value={level} onChange={(e) => setLevel(e.target.value)}><option value="view">View only</option><option value="edit">View and add records</option></select></div>
          <div><label className="label" htmlFor="inv-days">Access expires</label>
            <select id="inv-days" className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={0}>Never (until revoked)</option><option value={7}>After 7 days</option><option value={30}>After 30 days</option><option value={90}>After 90 days</option></select></div>
        </div>
        <fieldset>
          <legend className="label">What can they access?</legend>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-[#9b83c9]" checked={all} onChange={(e) => setAll(e.target.checked)} />Everything</label>
          {!all && (
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {AREAS.map(([v, l]) => (
                <label key={v} className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#9b83c9]" checked={areas.includes(v)} onChange={(e) => setAreas((a) => e.target.checked ? [...a, v] : a.filter((x) => x !== v))} />{l}</label>
              ))}
            </div>
          )}
        </fieldset>
        {error && <Alert tone="danger">{error}</Alert>}
        {link && (
          <Alert tone="success" title="Invitation created">
            Send this private link to {perms[0]?.invited_email ?? "them"}:
            <div className="mt-2 flex gap-2"><input readOnly className="input bg-white text-xs" value={link} aria-label="Invitation link" />
              <button type="button" className="btn-soft shrink-0" onClick={() => { navigator.clipboard.writeText(link); toast("Link copied"); }}><Copy className="h-4 w-4" />Copy</button></div>
          </Alert>
        )}
        <div className="flex justify-end"><button className="btn-primary" disabled={busy || !email}>{busy ? <Spinner /> : <UserPlus className="h-4 w-4" />}Create invitation</button></div>
      </form>

      <div className="card">
        <h3 className="mb-3 font-semibold">People with access</h3>
        {perms.length === 0 ? <p className="text-sm text-muted">Only you can see this child&apos;s information.</p> : (
          <ul className="divide-y divide-[#f1edf7]">
            {perms.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                <div className="flex-1 text-sm">
                  <p className="font-medium">{p.invited_email}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge>{humanize(p.role)}</Badge>
                    <Badge tone={p.permission_level === "edit" ? "pink" : "sky"}>{p.permission_level === "edit" ? "Can add records" : "View only"}</Badge>
                    <Badge tone={p.status === "active" ? "sage" : p.status === "pending" ? "amber" : "gray"}>{p.status}</Badge>
                    {p.expires_at && <Badge tone="gray">expires {formatDate(p.expires_at)}</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted">{p.areas ? `Areas: ${p.areas.map(humanize).join(", ")}` : "All areas"}</p>
                </div>
                {p.status === "pending" && <button className="btn-ghost min-h-9 text-xs" onClick={() => { navigator.clipboard.writeText(`${origin}/invite/${p.invite_token}`); toast("Invitation link copied"); }}><Copy className="h-4 w-4" />Copy link</button>}
                {p.status !== "revoked" && <ConfirmButton className="btn-danger min-h-9 text-xs" message="Revoke this person's access?" onConfirm={async () => { const r = await revokeCaregiver(p.id); if (!r.ok) toast(r.error, "error"); else toast("Access revoked"); router.refresh(); }}>Revoke</ConfirmButton>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
