"use client";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    createClient().from("app_errors").insert({ message: error.message.slice(0, 1000), digest: error.digest ?? null, path: window.location.pathname }).then(() => {});
  }, [error]);
  return (
    <div className="card mx-auto max-w-lg text-center">
      <p className="text-3xl" aria-hidden>🌧️</p>
      <h1 className="h2 mt-2">Something went wrong</h1>
      <p className="mt-1 text-sm text-muted">The error has been logged. Your data is safe.</p>
      <button className="btn-primary mt-4" onClick={reset}>Try again</button>
    </div>
  );
}
