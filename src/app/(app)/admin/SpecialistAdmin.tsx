"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, useToast } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { credentialDocumentUrl, reviewCredential, reviewListing, runExpiryCheck, verifyDetail } from "@/lib/actions/specialists";

type R = { ok: true } | { ok: false; error: string };
function useRun() {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  return { pending, run: (fn: () => Promise<R>, msg: string) => start(async () => { const r = await fn(); if (!r.ok) toast(r.error, "error"); else { toast(msg); router.refresh(); } }) };
}

export function OpenCredentialDoc({ path }: { path: string }) {
  const toast = useToast();
  return <Button variant="ghost" onClick={async () => { const u = await credentialDocumentUrl(path); if (u) window.open(u, "_blank", "noopener"); else toast("Document unavailable", "error"); }}>📄 Open document</Button>;
}

export function CredentialReview({ id }: { id: string }) {
  const { pending, run } = useRun();
  const [status, setStatus] = useState("verified");
  const [method, setMethod] = useState("prc_online");
  const [notes, setNotes] = useState("");
  return (
    <form className="mt-2 grid gap-2 rounded-2xl bg-lavender-soft/50 p-3 sm:grid-cols-[10rem_12rem_1fr_auto]" onSubmit={(e) => { e.preventDefault(); run(() => reviewCredential(id, status, status === "verified" ? method : null, notes), "Credential updated"); }}>
      <label className="sr-only" htmlFor={`cs-${id}`}>Decision</label>
      <select id={`cs-${id}`} className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="under_review">Under review</option><option value="verified">Verified</option><option value="rejected">Rejected</option><option value="expired">Expired</option>
      </select>
      <label className="sr-only" htmlFor={`cm-${id}`}>Method</label>
      <select id={`cm-${id}`} className="input" value={method} onChange={(e) => setMethod(e.target.value)} disabled={status !== "verified"}>
        <option value="prc_online">PRC online verification</option><option value="issuing_body">Confirmed with issuing body</option><option value="document_review">Document review</option>
        <option value="clinic_contact">Confirmed with clinic</option><option value="direct_contact">Direct contact</option><option value="other">Other</option>
      </select>
      <label className="sr-only" htmlFor={`cn-${id}`}>Notes</label>
      <input id={`cn-${id}`} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} placeholder="How you checked it (required to verify or reject)" />
      <Button type="submit" loading={pending}>Save</Button>
    </form>
  );
}

export function ListingReview({ id }: { id: string }) {
  const { pending, run } = useRun();
  const [status, setStatus] = useState("verified");
  const [notes, setNotes] = useState("");
  return (
    <form className="grid gap-2 sm:grid-cols-[12rem_1fr_auto]" onSubmit={(e) => { e.preventDefault(); run(() => reviewListing(id, status, notes), "Listing updated"); }}>
      <label className="sr-only" htmlFor={`ls-${id}`}>Listing decision</label>
      <select id={`ls-${id}`} className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="under_review">Under review</option><option value="needs_info">Additional information required</option><option value="verified">Verify & list</option><option value="rejected">Reject</option><option value="suspended">Pause listing</option>
      </select>
      <label className="sr-only" htmlFor={`ln-${id}`}>Note to the professional</label>
      <input id={`ln-${id}`} className="input" required minLength={5} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} placeholder="Note shown to the professional" />
      <Button type="submit" loading={pending}>Save</Button>
    </form>
  );
}

export function DetailVerify({ kind, id, verified, label }: { kind: "clinic" | "availability" | "service_fee" | "fees" | "payment"; id: string; verified: boolean; label: string }) {
  const { pending, run } = useRun();
  const [notes, setNotes] = useState("");
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => verifyDetail(kind, id, !verified, notes || "Cleared"), verified ? "Verification cleared" : "Marked as verified"); }}>
      <span className="text-sm">{verified ? "✓ " : ""}{label}</span>
      {!verified && <><label className="sr-only" htmlFor={`dv-${kind}-${id}`}>How it was checked</label><input id={`dv-${kind}-${id}`} className="input min-h-9 w-56 text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="How it was checked" minLength={5} required /></>}
      <Button type="submit" variant={verified ? "ghost" : "tertiary"} loading={pending} className="min-h-9">{verified ? "Clear" : "Verify"}</Button>
    </form>
  );
}

export function ExpiryCheckButton() {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button variant="secondary" loading={pending} onClick={() => start(async () => {
      const r = await runExpiryCheck();
      if (!r.ok) { toast(r.error, "error"); return; }
      toast(`${r.data?.count ?? 0} credential(s) marked expired`); router.refresh();
    })}>Run expiry check now</Button>
  );
}

/** Records a professional review of guide content or a questionnaire question. */
export function GuideReviewForm({ contentId, questionId, defaultName }: { contentId?: string; questionId?: string; defaultName: string }) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <form className="mt-2 grid gap-2 rounded-2xl bg-lavender-soft/50 p-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget); const form = e.currentTarget;
      setBusy(true);
      const { error } = await createClient().from("content_review_records").insert({
        content_id: contentId ?? null, question_id: questionId ?? null, reviewer_name: String(f.get("name")).trim(), reviewer_credentials: String(f.get("creds")).trim(),
        decision: String(f.get("decision")), comments: String(f.get("comments") ?? "").trim() || null, reviewed_on: String(f.get("date")),
      });
      setBusy(false);
      if (error) { toast(error.message, "error"); return; }
      toast("Review recorded"); form.reset(); router.refresh();
    }}>
      <input name="name" className="input" required minLength={3} maxLength={120} defaultValue={defaultName} placeholder="Reviewer full name" aria-label="Reviewer name" />
      <input name="creds" className="input" required minLength={2} maxLength={200} placeholder="Credentials, e.g. MD, Developmental Pediatrician" aria-label="Reviewer credentials" />
      <select name="decision" className="input" aria-label="Decision"><option value="approved">Approve</option><option value="changes_requested">Request changes</option><option value="comment">Comment only</option></select>
      <input name="date" type="date" className="input" required defaultValue={new Date().toISOString().slice(0, 10)} max={new Date().toISOString().slice(0, 10)} aria-label="Review date" />
      <textarea name="comments" className="input min-h-16 sm:col-span-2" maxLength={3000} placeholder="Comments" aria-label="Comments" />
      <div className="sm:col-span-2"><Button type="submit" loading={busy}>Record review</Button></div>
      <p className="text-xs text-muted sm:col-span-2">Only record a review that a qualified professional actually carried out. The name and credentials are shown to parents.</p>
    </form>
  );
}
