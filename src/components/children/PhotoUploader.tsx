"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { uploadChildFile } from "@/components/records/media";
import { setChildPhoto } from "@/lib/actions/children";
import { Spinner, useToast } from "@/components/ui";

export function PhotoUploader({ childId, name, url, canEdit }: { childId: string; name: string; url: string | null; canEdit: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  return (
    <div className="relative h-24 w-24 shrink-0">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={name} className="h-24 w-24 rounded-3xl object-cover shadow" />
      ) : <div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-pink text-4xl font-bold text-[#9a4566]">{name[0]}</div>}
      {canEdit && (
        <label className="absolute -bottom-1 -right-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-lavender-strong text-white shadow" title="Change photo">
          {busy ? <Spinner /> : <Camera className="h-4 w-4" />}
          <span className="sr-only">Change profile photo</span>
          <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            setBusy(true);
            try {
              const path = await uploadChildFile(childId, "profile", f);
              const r = await setChildPhoto(childId, path);
              if (!r.ok) throw new Error(r.error);
              toast("Photo updated"); router.refresh();
            } catch (err) { toast(err instanceof Error ? err.message : "Upload failed", "error"); }
            finally { setBusy(false); }
          }} />
        </label>
      )}
    </div>
  );
}
