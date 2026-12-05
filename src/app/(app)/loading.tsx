export default function Loading() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-56 rounded-full bg-lavender-soft" />
      <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-32 rounded-[var(--radius-card)] bg-white" />)}</div>
      <div className="h-64 rounded-[var(--radius-card)] bg-white" />
    </div>
  );
}
