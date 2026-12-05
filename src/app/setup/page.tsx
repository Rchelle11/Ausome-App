import { isSupabaseConfigured } from "@/lib/env";
import { redirect } from "next/navigation";

export const metadata = { title: "Setup required" };

export default function SetupPage() {
  if (isSupabaseConfigured) redirect("/login");
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <div className="card">
        <h1 className="h1">👣 LittleSteps needs a database</h1>
        <p className="mt-3 text-sm text-muted">Supabase environment variables are not set, so the app cannot sign anyone in or store data. Nothing is faked — follow these steps:</p>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
          <li>Create a Supabase project at supabase.com.</li>
          <li>Run the SQL files in <code>supabase/migrations</code> (in order), then <code>supabase/seed.sql</code>.</li>
          <li>Copy <code>.env.example</code> to <code>.env.local</code> and fill in <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.</li>
          <li>Optional: set <code>ANTHROPIC_API_KEY</code> (server-side only) to enable the AI assistant.</li>
          <li>Restart the dev server.</li>
        </ol>
        <p className="mt-4 text-sm text-muted">See README.md for full instructions.</p>
      </div>
    </main>
  );
}
