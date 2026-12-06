"use client";

import { useState } from "react";
import { completeParentOnboarding } from "@/lib/actions/settings";
import { Button, useToast } from "@/components/ui";

export function OnboardingForm({ initial }: { initial: { display_name: string; phone: string | null; language: "en" | "fil" } }) {
  const toast = useToast();
  const [v, setV] = useState({ ...initial, phone: initial.phone ?? "" });
  const [busy, setBusy] = useState(false);
  const fil = v.language === "fil";
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      const r = await completeParentOnboarding(v);
      if (!r.ok) { setBusy(false); toast(r.error, "error"); return; }
      window.location.assign(r.data!.next);
    }}>
      <div><label className="label" htmlFor="ob-name">{fil ? "Pangalan mo" : "Your name"}</label>
        <input id="ob-name" className="input" autoComplete="name" required maxLength={80} value={v.display_name} onChange={(e) => setV({ ...v, display_name: e.target.value })} /></div>
      <div><label className="label" htmlFor="ob-phone">{fil ? "Contact number (opsyonal)" : "Contact number (optional)"}</label>
        <input id="ob-phone" className="input" type="tel" autoComplete="tel" maxLength={30} value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></div>
      <fieldset><legend className="label">{fil ? "Wika ng app" : "App language"}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["en", "fil"] as const).map((l) => (
            <label key={l} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border-2 text-sm font-bold transition ${v.language === l ? "border-lavender-strong bg-lavender-soft text-lavender-dark" : "border-line bg-white"}`}>
              <input type="radio" name="lang" className="sr-only" checked={v.language === l} onChange={() => setV({ ...v, language: l })} />{l === "en" ? "English" : "Filipino"}
            </label>
          ))}
        </div>
      </fieldset>
      <Button type="submit" loading={busy} className="w-full">{fil ? "Susunod: idagdag ang anak mo →" : "Next: add your child →"}</Button>
    </form>
  );
}
