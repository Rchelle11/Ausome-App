"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Volume2, Trash2, Plus, Delete, Languages, Pencil } from "lucide-react";
import { saveTile, deleteTile } from "@/lib/actions/aac";
import { saveRecord, getSignedUrl } from "@/lib/actions/records";
import { Alert, Badge, ConfirmButton, Modal, Spinner, useToast } from "@/components/ui";
import { FileInput, SignedMedia } from "@/components/records/media";
import { cn } from "@/lib/utils";

export type Tile = { id: string; child_id: string | null; category: string; label_en: string; label_fil: string | null; phrase_en: string | null; phrase_fil: string | null; icon: string | null; image_path: string | null; audio_path: string | null; position: number };

const CATEGORIES = ["food", "drinks", "emotions", "activities", "people", "places", "help", "break", "toilet", "pain", "yes", "no", "custom"];
const CAT_LABEL: Record<string, [string, string]> = {
  food: ["Food", "Pagkain"], drinks: ["Drinks", "Inumin"], emotions: ["Emotions", "Damdamin"], activities: ["Activities", "Gawain"], people: ["People", "Tao"],
  places: ["Places", "Lugar"], help: ["Help", "Tulong"], break: ["Break", "Pahinga"], toilet: ["Toilet", "CR"], pain: ["Pain", "Sakit"], yes: ["Yes", "Oo"], no: ["No", "Hindi"], custom: ["My tiles", "Akin"],
};
const CAT_TONE: Record<string, string> = { food: "bg-pink", drinks: "bg-sky", emotions: "bg-lavender-soft", activities: "bg-sage", people: "bg-cream", places: "bg-sky", help: "bg-amber-50", break: "bg-sage", toilet: "bg-sky", pain: "bg-red-50", yes: "bg-sage", no: "bg-pink", custom: "bg-lavender-soft" };

function speak(text: string, lang: "en" | "fil") {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const u = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  const want = lang === "fil" ? ["fil", "tl"] : ["en"];
  const v = voices.find((x) => want.some((w) => x.lang.toLowerCase().startsWith(w)));
  if (v) u.voice = v;
  u.lang = lang === "fil" ? "fil-PH" : "en-US";
  u.rate = 0.9;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
  return true;
}

export function AacBoard({ tiles, childId, canEdit }: { tiles: Tile[]; childId: string; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [lang, setLang] = useState<"en" | "fil">("en");
  const [cat, setCat] = useState("all");
  const [strip, setStrip] = useState<Tile[]>([]);
  const [log, setLog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState<Partial<Tile> | null>(null);
  const [saving, setSaving] = useState(false);
  const [ttsOk, setTtsOk] = useState(true);
  const [hasFilVoice, setHasFilVoice] = useState(true);

  useEffect(() => {
    if (!("speechSynthesis" in window)) { setTtsOk(false); return; }
    const check = () => setHasFilVoice(window.speechSynthesis.getVoices().some((v) => /^(fil|tl)/i.test(v.lang)));
    check();
    window.speechSynthesis.onvoiceschanged = check;
  }, []);

  const shown = useMemo(() => tiles.filter((t) => cat === "all" || t.category === cat).sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.position - b.position), [tiles, cat]);
  const label = (t: Tile) => (lang === "fil" ? t.label_fil || t.label_en : t.label_en);
  const phrase = (t: Tile) => (lang === "fil" ? t.phrase_fil || t.label_fil || t.phrase_en || t.label_en : t.phrase_en || t.label_en);

  const tap = async (t: Tile) => {
    setStrip((s) => [...s, t].slice(-8));
    if (t.audio_path) {
      const url = await getSignedUrl(t.audio_path);
      if (url) { new Audio(url).play().catch(() => speak(phrase(t), lang)); }
    } else speak(phrase(t), lang);
    if (log && canEdit) {
      await saveRecord("communication", childId, { kind: "aac", description: `Selected AAC tile: ${t.label_en}${t.label_fil ? ` / ${t.label_fil}` : ""}`, observed_at: new Date().toISOString(), successful: null, context: "AAC board" });
    }
  };

  return (
    <div className="space-y-4">
      {!ttsOk && <Alert tone="warn">This browser does not support text-to-speech. Tiles still work visually, and recorded audio will play.</Alert>}
      {lang === "fil" && ttsOk && !hasFilVoice && <Alert tone="warn">No Filipino voice is installed on this device, so speech may use an English voice. You can record your own audio for any tile.</Alert>}

      <div className="card sticky top-16 z-10 flex items-center gap-2 p-3 lg:top-4">
        <div className="flex min-h-14 flex-1 flex-wrap items-center gap-1.5 rounded-2xl bg-cream p-2" aria-live="polite" aria-label="Message">
          {strip.length === 0 ? <span className="px-2 text-sm text-muted">Tap pictures to build a message</span> : strip.map((t, i) => (
            <span key={i} className="flex items-center gap-1 rounded-xl bg-white px-2 py-1 text-sm shadow-sm"><span aria-hidden>{t.icon}</span>{label(t)}</span>
          ))}
        </div>
        <button className="btn-primary h-14 w-14 px-0" aria-label="Speak message" disabled={!strip.length} onClick={() => speak(strip.map(phrase).join(". "), lang)}><Volume2 className="h-6 w-6" /></button>
        <button className="btn-soft h-14 w-14 px-0" aria-label="Clear last" disabled={!strip.length} onClick={() => setStrip((s) => s.slice(0, -1))}><Delete className="h-5 w-5" /></button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-soft min-h-9" onClick={() => setLang(lang === "en" ? "fil" : "en")}><Languages className="h-4 w-4" />{lang === "en" ? "English" : "Filipino"}</button>
        {canEdit && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#9b83c9]" checked={log} onChange={(e) => setLog(e.target.checked)} />Log taps to communication history</label>}
        {canEdit && <button className={cn("btn-ghost ml-auto min-h-9", editMode && "bg-lavender-soft")} onClick={() => setEditMode(!editMode)}><Pencil className="h-4 w-4" />{editMode ? "Done editing" : "Customize board"}</button>}
        {canEdit && editMode && <button className="btn-primary min-h-9" onClick={() => setForm({ category: "custom" })}><Plus className="h-4 w-4" />New tile</button>}
      </div>

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {["all", ...CATEGORIES].map((c) => (
          <button key={c} onClick={() => setCat(c)} className={cn("whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium", cat === c ? "bg-lavender-strong text-white" : "bg-white")}>
            {c === "all" ? (lang === "fil" ? "Lahat" : "All") : CAT_LABEL[c][lang === "fil" ? 1 : 0]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
        {shown.map((t) => (
          <div key={t.id} className="relative">
            <button onClick={() => tap(t)} className={cn("flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-3xl border-2 border-white p-2 text-center shadow-[var(--shadow-soft)] transition active:scale-95", CAT_TONE[t.category])} aria-label={phrase(t)}>
              {t.image_path ? <SignedMedia path={t.image_path} alt="" className="h-14 w-14 rounded-xl object-cover" /> : <span className="text-4xl" aria-hidden>{t.icon ?? "⭐"}</span>}
              <span className="text-sm font-semibold leading-tight">{label(t)}</span>
            </button>
            {editMode && t.child_id && (
              <div className="absolute right-1 top-1 flex gap-1">
                <button className="rounded-full bg-white p-1.5 shadow" aria-label={`Edit ${t.label_en}`} onClick={() => setForm(t)}><Pencil className="h-3.5 w-3.5" /></button>
                <ConfirmButton className="rounded-full bg-white p-1.5 text-red-600 shadow" message="Delete this tile?" onConfirm={async () => { const r = await deleteTile(childId, t.id); if (!r.ok) toast(r.error, "error"); router.refresh(); }}><Trash2 className="h-3.5 w-3.5" /></ConfirmButton>
              </div>
            )}
            {editMode && !t.child_id && <Badge tone="gray" className="absolute left-1 top-1 text-[10px]">default</Badge>}
          </div>
        ))}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit tile" : "New tile"}>
        {form && (
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
            e.preventDefault(); setSaving(true);
            const r = await saveTile(childId, { category: (form.category ?? "custom") as never, label_en: form.label_en ?? "", label_fil: form.label_fil ?? null, phrase_en: form.phrase_en ?? null, phrase_fil: form.phrase_fil ?? null, icon: form.icon ?? null, image_path: form.image_path ?? null, audio_path: form.audio_path ?? null }, form.id);
            setSaving(false);
            if (!r.ok) return toast(r.error, "error");
            toast("Tile saved"); setForm(null); router.refresh();
          }}>
            <div><label className="label" htmlFor="t-cat">Category</label><select id="t-cat" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c} value={c}>{CAT_LABEL[c][0]}</option>)}</select></div>
            <div><label className="label" htmlFor="t-icon">Emoji (optional)</label><input id="t-icon" className="input" maxLength={8} value={form.icon ?? ""} onChange={(e) => setForm({ ...form, icon: e.target.value })} /></div>
            <div><label className="label" htmlFor="t-len">Label (English) *</label><input id="t-len" required className="input" value={form.label_en ?? ""} onChange={(e) => setForm({ ...form, label_en: e.target.value })} /></div>
            <div><label className="label" htmlFor="t-lfil">Label (Filipino)</label><input id="t-lfil" className="input" value={form.label_fil ?? ""} onChange={(e) => setForm({ ...form, label_fil: e.target.value })} /></div>
            <div><label className="label" htmlFor="t-pen">Phrase to speak (English)</label><input id="t-pen" className="input" value={form.phrase_en ?? ""} onChange={(e) => setForm({ ...form, phrase_en: e.target.value })} /></div>
            <div><label className="label" htmlFor="t-pfil">Phrase to speak (Filipino)</label><input id="t-pfil" className="input" value={form.phrase_fil ?? ""} onChange={(e) => setForm({ ...form, phrase_fil: e.target.value })} /></div>
            <div className="sm:col-span-2"><p className="label">Picture (optional)</p><FileInput childId={childId} area="aac" accept="image/*" value={form.image_path ?? null} onChange={(p) => setForm({ ...form, image_path: p })} /></div>
            <div className="sm:col-span-2"><p className="label">Recorded audio (optional — plays instead of the computer voice)</p><FileInput childId={childId} area="aac" accept="audio/*" value={form.audio_path ?? null} onChange={(p) => setForm({ ...form, audio_path: p })} /></div>
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" disabled={saving}>{saving && <Spinner />}Save tile</button></div>
          </form>
        )}
      </Modal>
    </div>
  );
}
