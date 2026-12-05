"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveRecord } from "@/lib/actions/records";
import { Alert, Spinner, useToast } from "@/components/ui";
import { cn } from "@/lib/utils";

export const EMOTION_CARDS = [
  { value: "happy", en: "Happy", fil: "Masaya", emoji: "😊", tone: "bg-[#FFF1C9]" },
  { value: "sad", en: "Sad", fil: "Malungkot", emoji: "😢", tone: "bg-sky" },
  { value: "angry", en: "Angry", fil: "Galit", emoji: "😠", tone: "bg-[#FBD5D0]" },
  { value: "scared", en: "Scared", fil: "Takot", emoji: "😨", tone: "bg-lavender-soft" },
  { value: "tired", en: "Tired", fil: "Pagod", emoji: "😴", tone: "bg-[#E7E3EE]" },
  { value: "excited", en: "Excited", fil: "Sabik", emoji: "🤩", tone: "bg-pink" },
  { value: "worried", en: "Worried", fil: "Nag-aalala", emoji: "😟", tone: "bg-sage" },
  { value: "overwhelmed", en: "Overwhelmed", fil: "Sobra na", emoji: "😵‍💫", tone: "bg-[#F6E0F0]" },
];

const SUGGESTIONS: Record<string, string[]> = {
  happy: ["Share the moment: name the feeling together", "Notice what made this a happy moment"],
  sad: ["Offer closeness or a comfort item", "Name the feeling softly: “You feel sad”"],
  angry: ["Give space and keep everyone safe", "Offer the “break” card", "Reduce words and noise"],
  scared: ["Stay close and calm", "Explain what will happen next with pictures"],
  tired: ["Offer a quiet rest", "Dim lights and lower demands"],
  excited: ["Enjoy it together", "Offer movement if your child needs it"],
  worried: ["Use a visual schedule to show what's next", "Offer a comfort object"],
  overwhelmed: ["Move to a quieter space", "Offer ear defenders or a comfort item", "Wait — fewer words, no demands"],
};

export function EmotionCards({ childId, canEdit, helpers }: { childId: string; canEdit: boolean; helpers: string[] }) {
  const router = useRouter();
  const toast = useToast();
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [fil, setFil] = useState(false);

  const choose = async (value: string, label: string) => {
    setPicked(value);
    if ("speechSynthesis" in window) { const u = new SpeechSynthesisUtterance(fil ? label : `I feel ${label.toLowerCase()}`); u.lang = fil ? "fil-PH" : "en-US"; speechSynthesis.cancel(); speechSynthesis.speak(u); }
    if (!canEdit) return;
    setBusy(value);
    const r = await saveRecord("emotions", childId, { emotion: value, reported_by: "child_selected", recorded_at: new Date().toISOString() });
    setBusy(null);
    if (!r.ok) return toast(r.error, "error");
    toast("Feeling recorded"); router.refresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><p className="text-sm text-muted">Your child can tap how they feel. Every way of expressing feelings is valid — eye contact or facial expressions are never required.</p>
        <button className="btn-soft min-h-9 shrink-0" onClick={() => setFil(!fil)}>{fil ? "Filipino" : "English"}</button></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {EMOTION_CARDS.map((e) => (
          <button key={e.value} onClick={() => choose(e.value, fil ? e.fil : e.en)} aria-pressed={picked === e.value}
            className={cn("flex aspect-square flex-col items-center justify-center gap-2 rounded-3xl border-4 text-lg font-bold shadow-[var(--shadow-soft)] transition active:scale-95", e.tone, picked === e.value ? "border-lavender" : "border-white")}>
            <span className="text-5xl" aria-hidden>{e.emoji}</span>{fil ? e.fil : e.en}{busy === e.value && <Spinner />}
          </button>
        ))}
      </div>
      {picked && (
        <Alert tone="info" title="Ideas that may help">
          <ul className="list-disc space-y-0.5 pl-5">{[...SUGGESTIONS[picked], ...helpers.slice(0, 3).map((h) => `From your calming profile: ${h}`)].map((s) => <li key={s}>{s}</li>)}</ul>
        </Alert>
      )}
    </div>
  );
}
