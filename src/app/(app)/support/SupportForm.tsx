"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupportRequest } from "@/lib/actions/platform";
import { SUPPORT_CATEGORIES, SUPPORT_LABEL, type SupportCategory } from "@/lib/platform/text";
import { Button, useToast } from "@/components/ui";

export function SupportForm({ lang, initialCategory }: { lang: "en" | "fil"; initialCategory: SupportCategory }) {
  const t = (en: string, f: string) => (lang === "fil" ? f : en);
  const toast = useToast();
  const router = useRouter();
  const [category, setCategory] = useState<SupportCategory>(initialCategory);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="grid gap-3" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      const r = await createSupportRequest({ category, subject, body });
      setBusy(false);
      if (!r.ok) { toast(r.error, "error"); return; }
      toast(t("Sent. We'll reply here and notify you.", "Naipadala. Sasagot kami dito at aabisuhan ka."));
      setSubject(""); setBody(""); router.refresh();
    }}>
      <label><span className="label">{t("Topic", "Paksa")}</span>
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value as SupportCategory)}>
          {SUPPORT_CATEGORIES.map((c) => <option key={c} value={c}>{SUPPORT_LABEL[c][lang]}</option>)}
        </select>
      </label>
      <label><span className="label">{t("Subject", "Paksa ng mensahe")}</span>
        <input className="input" value={subject} maxLength={160} onChange={(e) => setSubject(e.target.value)} required minLength={3} />
      </label>
      <label><span className="label">{t("How can we help?", "Paano kami makakatulong?")}</span>
        <textarea className="input min-h-32" value={body} maxLength={4000} onChange={(e) => setBody(e.target.value)} required minLength={5} />
        <span className="text-xs text-muted">{t("Please don't include passwords or card numbers.", "Huwag isama ang password o numero ng card.")}</span>
      </label>
      <div><Button type="submit" loading={busy}>{t("Send request", "Ipadala")}</Button></div>
    </form>
  );
}
