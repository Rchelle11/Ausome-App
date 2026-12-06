"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { Alert, Spinner, useToast } from "@/components/ui";
import { createPost } from "@/lib/actions/community";
import { screenText } from "@/lib/community/screen";
import { SCREEN_REASONS } from "@/lib/community/text";
import { createClient } from "@/lib/supabase/client";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Category = { id: string; slug: string; name_en: string; name_fil: string; emoji: string };

/** Re-encode on the device: max 1600px JPEG. This also drops hidden photo data such as GPS location. */
async function prepareImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose a photo.");
  if (file.size > 25 * 1024 * 1024) throw new Error("Photo is too large.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read photo"))), "image/jpeg", 0.85));
}

export function Composer({ lang, userId, categories, group, initialType = "post", initialCategory, isProfessional }: {
  lang: Lang; userId: string; categories: Category[]; group?: { id: string; name: string } | null;
  initialType?: "post" | "question" | "professional"; initialCategory?: string; isProfessional: boolean;
}) {
  const fil = lang === "fil";
  const router = useRouter();
  const toast = useToast();
  const [type, setType] = useState(initialType);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState(categories.find((c) => c.slug === initialCategory)?.id ?? "");
  const [image, setImage] = useState<{ path: string; preview: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const warning = useMemo(() => screenText(`${title} ${body}`), [title, body]);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const blob = await prepareImage(file);
      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error } = await createClient().storage.from("community-media").upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (error) throw new Error(error.message.includes("row-level") ? (fil ? "Hindi ka makakapag-upload ngayon." : "You can't upload right now.") : error.message);
      setImage({ path, preview: URL.createObjectURL(blob) });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Upload failed", "error");
    } finally { setUploading(false); }
  };
  const dropImage = async () => {
    if (image) await createClient().storage.from("community-media").remove([image.path]);
    setImage(null); setConsent(false);
  };

  const submit = async () => {
    setBusy(true);
    const r = await createPost({
      post_type: type, title: title || null, body, category_id: category || null, group_id: group?.id ?? null,
      image_path: image?.path ?? null, image_consent: consent,
    });
    setBusy(false);
    if (!r.ok) { toast(r.error, "error"); return; }
    if (r.data?.status === "pending_review") toast(fil ? "Naipadala! Mabilis muna itong susuriin ng moderator." : "Sent! A moderator will take a quick look first.");
    else toast(fil ? "Nai-post!" : "Posted!");
    router.push(`/community/post/${r.data!.id}`);
  };

  const types = [
    { v: "post" as const, label: fil ? "💬 Magbahagi" : "💬 Share", hint: fil ? "Kuwento, tagumpay, o tip" : "A story, a win, or a tip" },
    { v: "question" as const, label: fil ? "❓ Magtanong" : "❓ Ask", hint: fil ? "Humingi ng karanasan ng ibang magulang" : "Ask other parents what worked for them" },
    ...(isProfessional && !group ? [{ v: "professional" as const, label: fil ? "🩺 Artikulo" : "🩺 Article", hint: fil ? "Para sa Professional Corner" : "For the Professional Corner" }] : []),
  ];
  const canSend = body.trim().length > 0 && (type !== "question" || title.trim().length > 0) && (!image || consent) && !uploading && !busy;

  return (
    <div className="card space-y-4">
      {group && <p className="rounded-xl bg-sage px-3 py-2 text-sm">👥 {fil ? "Ipo-post sa grupo:" : "Posting in group:"} <b>{group.name}</b></p>}
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${types.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label={fil ? "Uri ng post" : "Post type"}>
        {types.map((x) => (
          <button key={x.v} type="button" role="radio" aria-checked={type === x.v} onClick={() => setType(x.v)}
            className={cn("rounded-2xl p-3 text-left transition", type === x.v ? "bg-lavender-strong text-white" : "bg-lavender-soft/60 hover:bg-lavender-soft")}>
            <span className="block text-sm font-bold">{x.label}</span>
            <span className={cn("block text-xs", type === x.v ? "text-white/85" : "text-muted")}>{x.hint}</span>
          </button>
        ))}
      </div>

      <label className="block">
        <span className="label">{type === "question" ? (fil ? "Ang tanong mo (maikli)" : "Your question (short)") : (fil ? "Pamagat (opsyonal)" : "Title (optional)")}</span>
        <input className="input" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder={type === "question" ? (fil ? "Hal. Paano ninyo tinuruan ng bagong pagkain?" : "e.g. How did you introduce new foods?") : ""} />
      </label>

      <label className="block">
        <span className="label">{type === "question" ? (fil ? "Dagdag na detalye" : "A bit more detail") : (fil ? "Ano ang gusto mong ibahagi?" : "What would you like to share?")}</span>
        <textarea className="input min-h-40" maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
        <span className="mt-1 block text-right text-xs text-muted">{body.length}/5000</span>
      </label>

      {warning && (
        <Alert tone="warn" title={fil ? "Bago mo i-post" : "Before you post"}>
          {fil ? "Ang sinulat mo ay " : "Your text "}{SCREEN_REASONS[warning]?.[lang]}. {fil
            ? "Kung ipo-post mo ito, susuriin muna ito ng moderator bago makita ng iba."
            : "If you post it, a moderator will review it before others can see it."}
        </Alert>
      )}

      <label className="block">
        <span className="label">{fil ? "Kategorya" : "Category"}</span>
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">{fil ? "Pumili (opsyonal)" : "Choose one (optional)"}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.emoji} {fil ? c.name_fil : c.name_en}</option>)}
        </select>
      </label>

      <div>
        <span className="label">{fil ? "Litrato (opsyonal)" : "Photo (optional)"}</span>
        {image ? (
          <div className="space-y-2">
            <div className="relative inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.preview} alt="" className="max-h-56 rounded-2xl" />
              <button type="button" onClick={dropImage} className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 shadow" aria-label={fil ? "Alisin ang litrato" : "Remove photo"}><X className="h-4 w-4" /></button>
            </div>
            <label className="flex items-start gap-2 rounded-2xl bg-pink/50 p-3 text-sm">
              <input type="checkbox" className="mt-1 accent-lavender" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>{fil
                ? "Kinukumpirma kong ang litrato ay ng sarili kong anak o may pahintulot ako, at walang nakikitang pangalan, paaralan, address o ibang batang walang pahintulot."
                : "I confirm this photo shows only my own child (or I have permission), and shows no names, school, address, or other children without their parents' permission."}</span>
            </label>
          </div>
        ) : (
          <label className={cn("flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line px-4 py-5 text-sm text-muted hover:border-lavender", uploading && "pointer-events-none")}>
            {uploading ? <Spinner /> : <ImagePlus className="h-5 w-5" />}
            {uploading ? (fil ? "Ina-upload…" : "Uploading…") : (fil ? "Magdagdag ng litrato" : "Add a photo")}
            <input type="file" accept="image/*" className="sr-only" disabled={uploading} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
          </label>
        )}
        <p className="mt-1 text-xs text-muted">{fil ? "Inaalis namin ang nakatagong lokasyon sa litrato bago i-upload." : "We remove hidden location data from the photo before uploading."}</p>
      </div>

      <p className="rounded-2xl bg-cream p-3 text-xs text-muted">🔒 {fil
        ? "Huwag magbahagi ng buong pangalan, paaralan, address, numero ng telepono, o mga medikal na rekord ng anak mo. Hindi kailanman naibabahagi rito ang mga rekord mo sa LittleSteps."
        : "Please don't share your child's full name, school, address, phone numbers, or medical records. Your LittleSteps records are never shared here."}</p>

      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={() => router.back()}>{fil ? "Kanselahin" : "Cancel"}</button>
        <button type="button" className="btn-primary" disabled={!canSend} onClick={submit}>{busy && <Spinner />}{fil ? "I-post" : "Post"}</button>
      </div>
    </div>
  );
}
