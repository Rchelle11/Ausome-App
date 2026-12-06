"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { openConversation } from "@/lib/actions/messages";
import { Button, useToast } from "@/components/ui";

/** Opens (or reuses) the conversation with a professional or, for professionals, with a parent. */
export function MessageButton({ lang, specialistId, parentId, bookingId, variant = "secondary", label }: {
  lang: Lang; specialistId: string; parentId?: string; bookingId?: string; variant?: "primary" | "secondary" | "ghost"; label?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button variant={variant} loading={busy} onClick={async () => {
      setBusy(true);
      const r = await openConversation(specialistId, parentId, bookingId);
      setBusy(false);
      if (!r.ok || !r.data) { toast(r.ok ? "Error" : r.error, "error"); return; }
      router.push(`/messages/${r.data.id}`);
    }}>
      <MessageCircle className="h-4 w-4" aria-hidden />{label ?? (lang === "fil" ? "Mag-message" : "Message")}
    </Button>
  );
}
