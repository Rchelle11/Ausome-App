"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileUp } from "lucide-react";
import { Spinner, useToast } from "@/components/ui";
import { applyProfessional, joinCommunity, joinGroup, leaveCommunity, leaveGroup, unblockUser, updateDisplayName } from "@/lib/actions/community";
import { TITLE_IN_NAME } from "@/lib/community/screen";
import { PROFESSIONS, type Profession } from "@/lib/community/text";
import { createClient } from "@/lib/supabase/client";
import type { Lang } from "@/lib/i18n";

export function JoinForm({ lang, suggestedName }: { lang: Lang; suggestedName: string }) {
  const fil = lang === "fil";
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(suggestedName);
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const titleProblem = TITLE_IN_NAME.test(name);

  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      const r = await joinCommunity({ display_name: name, accept });
      setBusy(false);
      if (!r.ok) { toast(r.error, "error"); return; }
      toast(fil ? "Maligayang pagdating sa Parent Circle! 💜" : "Welcome to Parent Circle! 💜");
      router.refresh();
    }}>
      <label className="block">
        <span className="label">{fil ? "Pangalang makikita ng ibang magulang" : "Name other parents will see"}</span>
        <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={fil ? "Hal. Mama ni Migs" : "e.g. Migs' Mom"} />
        <span className="mt-1 block text-xs text-muted">{fil ? "Puwedeng palayaw. Hindi ipapakita ang e-mail mo." : "A nickname is fine. Your e-mail is never shown."}</span>
        {titleProblem && <span className="mt-1 block text-xs text-red-700">{fil ? "Huwag gumamit ng propesyonal na titulo sa pangalan." : "Please don't use professional titles in your name."}</span>}
      </label>
      <label className="flex items-start gap-2 rounded-2xl bg-lavender-soft/60 p-3 text-sm">
        <input type="checkbox" className="mt-1 accent-lavender" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
        <span>{fil ? "Nabasa ko at susundin ko ang mga alituntunin ng komunidad." : "I have read and will follow the community guidelines."}</span>
      </label>
      <button className="btn-primary w-full" disabled={busy || !accept || name.trim().length < 2 || titleProblem}>{busy && <Spinner />}{fil ? "Sumali sa Parent Circle" : "Join Parent Circle"}</button>
    </form>
  );
}

export function GroupButton({ groupId, state, lang }: { groupId: string; state: "none" | "active" | "pending"; lang: Lang }) {
  const fil = lang === "fil";
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (state === "pending") return <span className="pill bg-amber-50 py-2 text-amber-800">{fil ? "Hinihintay ang pag-apruba" : "Waiting for approval"}</span>;
  return (
    <button type="button" disabled={busy} className={state === "active" ? "btn-ghost min-h-10" : "btn-primary min-h-10"} onClick={async () => {
      if (state === "active" && !window.confirm(fil ? "Umalis sa grupong ito?" : "Leave this group?")) return;
      setBusy(true);
      const r = state === "active" ? await leaveGroup(groupId) : await joinGroup(groupId);
      setBusy(false);
      if (!r.ok) { toast(r.error, "error"); return; }
      router.refresh();
    }}>
      {busy && <Spinner />}{state === "active" ? (fil ? "Umalis" : "Leave") : (fil ? "Sumali" : "Join")}
    </button>
  );
}

export function ProApplyForm({ lang, userId, current }: { lang: Lang; userId: string; current?: { profession: Profession; bio: string | null } | null }) {
  const fil = lang === "fil";
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState({
    profession: (current?.profession ?? "speech_language_pathologist") as Profession, bio: current?.bio ?? "",
    full_name: "", license_type: "", license_number: "", issuing_body: "PRC", attest: false,
  });
  const [doc, setDoc] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });

  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      if (!v.attest) { toast(fil ? "Pakikumpirma na totoo ang impormasyon." : "Please confirm the information is true.", "error"); return; }
      setBusy(true);
      const r = await applyProfessional({ ...v, attest: true, document_path: doc });
      setBusy(false);
      if (!r.ok) { toast(r.error, "error"); return; }
      toast(fil ? "Naipadala. Susuriin ng administrator ang credentials mo." : "Sent. An administrator will check your credentials.");
      router.refresh();
    }}>
      <label className="block"><span className="label">{fil ? "Propesyon" : "Profession"}</span>
        <select className="input" value={v.profession} onChange={set("profession")}>
          {(Object.keys(PROFESSIONS) as Profession[]).map((p) => <option key={p} value={p}>{PROFESSIONS[p][lang]}</option>)}
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label">{fil ? "Buong legal na pangalan" : "Full legal name"}</span><input className="input" value={v.full_name} onChange={set("full_name")} maxLength={120} required /></label>
        <label className="block"><span className="label">{fil ? "Lisensya o sertipikasyon" : "Licence or certification"}</span><input className="input" value={v.license_type} onChange={set("license_type")} maxLength={120} placeholder="e.g. Registered Occupational Therapist" required /></label>
        <label className="block"><span className="label">{fil ? "Numero ng lisensya" : "Licence number"}</span><input className="input" value={v.license_number} onChange={set("license_number")} maxLength={60} required /></label>
        <label className="block"><span className="label">{fil ? "Nagbigay (hal. PRC)" : "Issued by (e.g. PRC)"}</span><input className="input" value={v.issuing_body} onChange={set("issuing_body")} maxLength={120} required /></label>
      </div>
      <label className="block"><span className="label">{fil ? "Maikling bio (makikita ng mga magulang)" : "Short bio (shown to parents)"}</span><textarea className="input min-h-20" value={v.bio} onChange={set("bio")} maxLength={1000} /></label>
      <div>
        <span className="label">{fil ? "Kopya ng lisensya (opsyonal, pribado)" : "Copy of licence (optional, private)"}</span>
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#e4dff0] px-4 py-4 text-sm text-muted hover:border-lavender">
          {uploading ? <Spinner /> : <FileUp className="h-5 w-5" />}
          {doc ? (fil ? "Na-upload ✓ — pindutin para palitan" : "Uploaded ✓ — tap to replace") : (fil ? "Pumili ng PDF o larawan" : "Choose a PDF or image")}
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = "";
            if (!f) return;
            if (f.size > 10 * 1024 * 1024) { toast(fil ? "Hanggang 10 MB lang." : "Max 10 MB.", "error"); return; }
            setUploading(true);
            const path = `${userId}/${crypto.randomUUID()}-${f.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60)}`;
            const { error } = await createClient().storage.from("professional-docs").upload(path, f, { contentType: f.type });
            setUploading(false);
            if (error) toast(error.message, "error"); else setDoc(path);
          }} />
        </label>
        <p className="mt-1 text-xs text-muted">{fil ? "Ikaw at ang administrator lang ang makakakita nito." : "Only you and the administrators can see this."}</p>
      </div>
      <label className="flex items-start gap-2 rounded-2xl bg-lavender-soft/60 p-3 text-sm">
        <input type="checkbox" className="mt-1 accent-lavender" checked={v.attest} onChange={(e) => setV({ ...v, attest: e.target.checked })} />
        <span>{fil ? "Kinukumpirma kong totoo ang impormasyong ito at akin ang lisensyang ito." : "I confirm this information is true and this licence is mine."}</span>
      </label>
      <button className="btn-primary w-full" disabled={busy || uploading}>{busy && <Spinner />}{fil ? "Ipadala para sa beripikasyon" : "Submit for verification"}</button>
    </form>
  );
}

export function NameForm({ lang, current }: { lang: Lang; current: string }) {
  const fil = lang === "fil";
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(current);
  const [busy, setBusy] = useState(false);
  return (
    <form className="flex gap-2" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      const r = await updateDisplayName(name);
      setBusy(false);
      if (!r.ok) toast(r.error, "error"); else { toast(fil ? "Na-update" : "Updated"); router.refresh(); }
    }}>
      <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} aria-label={fil ? "Pangalan sa komunidad" : "Community name"} />
      <button className="btn-soft" disabled={busy || name.trim().length < 2}>{busy && <Spinner />}{fil ? "I-save" : "Save"}</button>
    </form>
  );
}

export function UnblockButton({ userId, lang }: { userId: string; lang: Lang }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn-ghost min-h-9" disabled={busy} onClick={async () => {
      setBusy(true);
      const r = await unblockUser(userId);
      setBusy(false);
      if (!r.ok) toast(r.error, "error"); else router.refresh();
    }}>{busy && <Spinner />}{lang === "fil" ? "I-unblock" : "Unblock"}</button>
  );
}

export function LeaveCommunityButton({ lang }: { lang: Lang }) {
  const fil = lang === "fil";
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn-danger" disabled={busy} onClick={async () => {
      if (!window.confirm(fil
        ? "Aalis ka sa Parent Circle. Mabubura ang lahat ng post, komento, reaksyon at litrato mo rito. Hindi ito maibabalik. Ituloy?"
        : "You'll leave Parent Circle. All your posts, comments, reactions and photos here will be deleted. This can't be undone. Continue?")) return;
      setBusy(true);
      const r = await leaveCommunity();
      setBusy(false);
      if (!r.ok) { toast(r.error, "error"); return; }
      window.location.assign("/community");
    }}>{busy && <Spinner />}{fil ? "Umalis sa Parent Circle at burahin ang aking mga post" : "Leave Parent Circle and delete my posts"}</button>
  );
}
