"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createDemoChild } from "@/lib/actions/children";
import { Spinner, useToast } from "@/components/ui";

export function DemoButton() {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  return (
    <button className="btn-ghost" disabled={busy} onClick={async () => {
      if (!confirm("Create a sample child profile filled with clearly-labelled DEMO data? You can delete it anytime.")) return;
      setBusy(true);
      const r = await createDemoChild();
      setBusy(false);
      if (!r.ok) return toast(r.error, "error");
      toast("Demo profile created");
      router.push("/dashboard");
      router.refresh();
    }}>{busy && <Spinner />}Load demo profile</button>
  );
}
