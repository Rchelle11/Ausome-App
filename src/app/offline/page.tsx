export const metadata = { title: "Offline" };
export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="card max-w-sm text-center">
        <div className="mb-2 text-4xl" aria-hidden>📶</div>
        <h1 className="h2">You&apos;re offline</h1>
        <p className="mt-2 text-sm text-muted">LittleSteps needs a connection to load and save your child&apos;s records securely. Please reconnect and try again.</p>
        <p className="mt-4 text-sm text-muted">In an emergency, call <strong>911</strong>.</p>
        <a href="/dashboard" className="btn-primary mt-4">Try again</a>
      </div>
    </main>
  );
}
