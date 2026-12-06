"use client";

import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton({ label }: { label: string }) {
  return (
    <button type="button" className="btn-soft w-full" onClick={async () => { await createClient().auth.signOut(); window.location.assign("/login"); }}>
      <LogOut className="h-4 w-4" aria-hidden />{label}
    </button>
  );
}
