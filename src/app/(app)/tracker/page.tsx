import Link from "next/link";
import { canEdit, getSession, requireChild } from "@/lib/session";
import { loadRecords } from "@/lib/data";
import { PageHeader } from "@/components/ui/server";
import { RecordManager } from "@/components/records/RecordManager";

export const metadata = { title: "Tracker" };

const TRACKERS = [
  { href: "/milestones", label: "Milestones", emoji: "🌟" }, { href: "/communication", label: "Communication", emoji: "🗣️" },
  { href: "/feeding", label: "Eating & feeding", emoji: "🍽️" }, { href: "/calmsteps", label: "CalmSteps", emoji: "💜" },
  { href: "/emotions", label: "Emotions", emoji: "😊" }, { href: "/sensory", label: "Sensory", emoji: "✨" },
  { href: "/routines", label: "Routines", emoji: "🗓️" }, { href: "/daily-living", label: "Daily living", emoji: "👕" },
  { href: "/sleep-health", label: "Sleep & health", emoji: "🌙" }, { href: "/therapy", label: "Therapy", emoji: "🩺" },
];

export default async function TrackerPage({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const { add } = await searchParams;
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const [records, edit] = await Promise.all([loadRecords(supabase, "daily_journals", child.id, "occurred_at"), canEdit(child, "journal")]);
  return (
    <div className="space-y-8">
      <PageHeader title="Tracker" emoji="📋" subtitle={`Everything you track for ${child.name}, in one place.`} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {TRACKERS.map((t) => (
          <Link key={t.href} href={t.href} className="card flex flex-col items-center gap-2 p-4 text-center text-sm font-semibold transition hover:-translate-y-0.5"><span className="text-3xl" aria-hidden>{t.emoji}</span>{t.label}</Link>
        ))}
      </div>
      <div id="journal">
        <RecordManager moduleKey="journal" childId={child.id} records={records} canEdit={edit} title="Daily journal & photos" addLabel="Add observation"
          autoOpen={add === "journal" || add === "photo"} presets={add === "photo" ? { entry_type: "photo" } : undefined} />
      </div>
    </div>
  );
}
