import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { humanize } from "@/lib/utils";
import { Alert } from "@/components/ui";
import { AcceptInvite } from "./AcceptInvite";

export const metadata = { title: "Invitation" };

const mask = (email: string) => email.replace(/^(.)(.*)(@.*)$/, (_, a: string, b: string, c: string) => `${a}${"•".repeat(Math.min(b.length, 6))}${c}`);

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = /^[0-9a-f-]{36}$/i.test(token);
  const supabase = await createClient();
  const { data } = valid ? await supabase.rpc("invitation_preview", { p_token: token }) : { data: null };
  const invite = (data as { child_name: string; role: string; permission_level: string; status: string; invited_email: string }[] | null)?.[0];
  const { data: { user } } = await supabase.auth.getUser();

  if (!invite) return <Alert tone="danger" title="Invitation not found">This invitation link is invalid or has been removed. Ask the parent to send a new one.</Alert>;
  if (invite.status !== "pending") return <Alert tone="warn" title="Invitation already used">This invitation is {invite.status === "active" ? "already accepted" : "no longer valid"}. <Link className="underline" href="/dashboard">Go to LittleSteps</Link></Alert>;

  const next = encodeURIComponent(`/invite/${token}`);
  return (
    <div className="space-y-4">
      <h1 className="h2">You&apos;re invited to help care for {invite.child_name}</h1>
      <ul className="space-y-1 text-sm">
        <li><span className="text-muted">Role:</span> {humanize(invite.role)}</li>
        <li><span className="text-muted">Access:</span> {invite.permission_level === "edit" ? "View and add records" : "View only"}</li>
        <li><span className="text-muted">Sent to:</span> {mask(invite.invited_email)}</li>
      </ul>
      {user ? (
        <>
          {user.email?.toLowerCase() !== invite.invited_email.toLowerCase() && <Alert tone="warn">You&apos;re signed in as {user.email}. This invitation can only be accepted by the account it was sent to.</Alert>}
          <AcceptInvite token={token} />
        </>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link className="btn-primary flex-1" href={`/login?next=${next}`}>Sign in to accept</Link>
          <Link className="btn-soft flex-1" href={`/signup?next=${next}`}>Create an account</Link>
        </div>
      )}
    </div>
  );
}
