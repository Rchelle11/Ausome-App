"use client";

import { useEffect, useState } from "react";
import { Paperclip, Upload, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getSignedUrl, registerUpload } from "@/lib/actions/records";
import { Spinner } from "@/components/ui";

const MAX_BYTES = 50 * 1024 * 1024;

export async function uploadChildFile(childId: string, area: string, file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error("File is larger than 50 MB");
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  const path = `${childId}/${area}/${crypto.randomUUID()}-${safe}`;
  const supabase = createClient();
  const { error } = await supabase.storage.from("child-media").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message.includes("row-level") ? "You don't have permission to upload files for this child." : error.message);
  await registerUpload(childId, path, file.name, file.type, file.size, area);
  return path;
}

export function SignedMedia({ path, alt = "", className }: { path?: string | null; alt?: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    if (path) getSignedUrl(path).then((u) => live && (u ? setUrl(u) : setFailed(true)));
    return () => { live = false; };
  }, [path]);
  if (!path) return null;
  if (failed) return <span className="text-xs text-muted">File unavailable</span>;
  if (!url) return <Spinner />;
  const lower = path.toLowerCase();
  if (/\.(mp4|mov|webm|m4v)$/.test(lower)) return <video src={url} controls className={className ?? "max-h-64 rounded-xl"} />;
  if (/\.(mp3|m4a|wav|ogg|aac|webm)$/.test(lower)) return <audio src={url} controls className="w-full" />;
  if (/\.(png|jpe?g|gif|webp|heic|avif)$/.test(lower)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={alt} className={className ?? "max-h-64 rounded-xl object-cover"} />;
  }
  return <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-lavender-dark underline"><Paperclip className="h-4 w-4" />Open file</a>;
}

export function FileInput({ childId, area, value, onChange, accept }: { childId: string; area: string; value: string | null; onChange: (path: string | null) => void; accept?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      {value ? (
        <div className="flex items-start gap-3">
          <SignedMedia path={value} className="max-h-32 rounded-xl" />
          <button type="button" className="btn-ghost min-h-9 px-3" onClick={() => onChange(null)}><X className="h-4 w-4" />Remove</button>
        </div>
      ) : (
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#e4dff0] px-4 py-5 text-sm text-muted hover:border-lavender">
          {busy ? <Spinner /> : <Upload className="h-4 w-4" />}
          {busy ? "Uploading…" : "Choose a file (stored privately)"}
          <input type="file" className="sr-only" accept={accept} disabled={busy} onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setBusy(true); setError(null);
            try { onChange(await uploadChildFile(childId, area, file)); } catch (err) { setError(err instanceof Error ? err.message : "Upload failed"); }
            finally { setBusy(false); e.target.value = ""; }
          }} />
        </label>
      )}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
