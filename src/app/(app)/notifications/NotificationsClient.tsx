"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import { markNotificationsRead } from "@/lib/actions/messages";
import { NOTIF_KINDS } from "@/lib/messages/text";
import { Button, useToast } from "@/components/ui";
import { cn } from "@/lib/utils";

type N = { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

export function NotificationRow({ lang, n }: { lang: Lang; n: N }) {
  const router = useRouter();
  const k = NOTIF_KINDS[n.kind] ?? NOTIF_KINDS.system;
  const when = new Intl.DateTimeFormat(lang === "fil" ? "fil-PH" : "en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(n.created_at));
  const read = () => { if (!n.read_at) markNotificationsRead([n.id]).then(() => router.refresh()); };
  const inner = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-lavender-soft text-lg" aria-hidden>{k.emoji}</span>
      <span className="min-w-0 flex-1">
        <span className={cn("block", n.read_at ? "font-medium" : "font-bold")}>{n.title}</span>
        {n.body && <span className="block text-sm text-muted">{n.body}</span>}
        <span className="block text-xs text-muted">{k[lang]} · {when}</span>
      </span>
      {!n.read_at && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-lavender-strong" aria-label={lang === "fil" ? "Hindi pa nababasa" : "Unread"} />}
    </>
  );
  // Only follow internal links.
  const safe = n.link && n.link.startsWith("/") && !n.link.startsWith("//") ? n.link : null;
  return (
    <li>
      {safe ? <Link href={safe} onClick={read} className="flex items-start gap-3 p-4 hover:bg-lavender-soft/50">{inner}</Link>
        : <button type="button" onClick={read} className="flex w-full items-start gap-3 p-4 text-left hover:bg-lavender-soft/50">{inner}</button>}
    </li>
  );
}

export function MarkAllRead({ lang }: { lang: Lang }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button variant="secondary" loading={busy} onClick={async () => {
      setBusy(true); const r = await markNotificationsRead("all"); setBusy(false);
      if (!r.ok) toast(r.error, "error"); else router.refresh();
    }}>{lang === "fil" ? "Markahang nabasa lahat" : "Mark all as read"}</Button>
  );
}
