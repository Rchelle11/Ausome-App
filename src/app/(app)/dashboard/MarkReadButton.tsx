"use client";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function MarkReadButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <button className="btn-ghost h-9 min-h-0 w-9 px-0" aria-label="Mark as done" onClick={async () => {
      await createClient().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
      router.refresh();
    }}><Check className="h-4 w-4" /></button>
  );
}
