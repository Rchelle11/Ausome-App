"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Trash2, Upload } from "lucide-react";
import { uploadChildFile } from "@/components/records/media";
import { getSignedUrl } from "@/lib/actions/records";
import { createClient } from "@/lib/supabase/client";
import { ConfirmButton, EmptyState, Spinner, useToast } from "@/components/ui";
import { formatDate, humanize } from "@/lib/utils";

type Doc = { id: string; storage_path: string; file_name: string; category: string; size_bytes: number | null; created_at: string };

export function Documents({ childId, docs, canEdit }: { childId: string; docs: Doc[]; canEdit: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  return (
    <div className="space-y-3">
      {canEdit && (
        <label className="btn-primary cursor-pointer">
          {busy ? <Spinner /> : <Upload className="h-4 w-4" />}Upload document (private)
          <input type="file" className="sr-only" accept=".pdf,image/*,.doc,.docx" disabled={busy} onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            setBusy(true);
            try { await uploadChildFile(childId, "therapy", f); toast("Document uploaded"); router.refresh(); }
            catch (err) { toast(err instanceof Error ? err.message : "Upload failed", "error"); }
            finally { setBusy(false); e.target.value = ""; }
          }} />
        </label>
      )}
      {docs.length === 0 ? <EmptyState icon="📄" title="No documents yet" hint="Upload therapy reports, assessments or school documents. Files are private and opened with expiring links." /> : (
        <ul className="card divide-y divide-[#f1edf7] p-2">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-3 p-2">
              <FileText className="h-5 w-5 text-lavender" />
              <button className="flex-1 text-left text-sm" onClick={async () => { const u = await getSignedUrl(d.storage_path); if (u) window.open(u, "_blank", "noopener"); else toast("Could not open file", "error"); }}>
                <p className="font-medium hover:underline">{d.file_name}</p>
                <p className="text-xs text-muted">{humanize(d.category)} · {formatDate(d.created_at)}{d.size_bytes ? ` · ${(d.size_bytes / 1024 / 1024).toFixed(1)} MB` : ""}</p>
              </button>
              {canEdit && <ConfirmButton className="btn-ghost min-h-9 px-2" message="Delete this file?" onConfirm={async () => {
                await createClient().storage.from("child-media").remove([d.storage_path]);
                const { error } = await createClient().from("uploaded_documents").delete().eq("id", d.id);
                if (error) toast(error.message, "error"); router.refresh();
              }}><Trash2 className="h-4 w-4" /></ConfirmButton>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
