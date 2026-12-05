"use client";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteChild } from "@/lib/actions/children";
import { ConfirmButton, useToast } from "@/components/ui";

export function DeleteChild({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const toast = useToast();
  return (
    <ConfirmButton message={`Permanently delete ${name}'s profile and ALL records, photos and files? This cannot be undone.`} onConfirm={async () => {
      const r = await deleteChild(id);
      if (!r.ok) return toast(r.error, "error");
      toast("Profile deleted"); router.push("/children"); router.refresh();
    }}><Trash2 className="h-4 w-4" />Delete profile</ConfirmButton>
  );
}
