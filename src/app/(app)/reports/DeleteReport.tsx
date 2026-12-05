"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { ConfirmButton, useToast } from "@/components/ui";
import { deleteReport } from "@/lib/actions/reports";

export function DeleteReport({ id }: { id: string }) {
  const toast = useToast();
  const router = useRouter();
  return (
    <ConfirmButton className="rounded-lg p-2 text-muted hover:text-red-600" message="Remove this report from the history?" onConfirm={async () => {
      const r = await deleteReport(id);
      if (r.ok) { toast("Removed"); router.refresh(); } else toast(r.error, "error");
    }}><Trash2 className="h-4 w-4" /><span className="sr-only">Delete</span></ConfirmButton>
  );
}
