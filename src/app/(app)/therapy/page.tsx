import { canEdit, getSession, requireChild } from "@/lib/session";
import { loadRecords } from "@/lib/data";
import { PageHeader } from "@/components/ui/server";
import { Alert } from "@/components/ui";
import { RecordManager } from "@/components/records/RecordManager";
import { TabPanels } from "@/components/TabPanels";
import { Documents } from "./Documents";
import { Calendar } from "./Calendar";

export const metadata = { title: "Therapy" };

export default async function TherapyPage({ searchParams }: { searchParams: Promise<{ add?: string; tab?: string }> }) {
  const { add, tab } = await searchParams;
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const [therapists, sessions, appts, docs, edit, editMedia] = await Promise.all([
    loadRecords(supabase, "therapy_profiles", child.id, "created_at"),
    loadRecords(supabase, "therapy_sessions", child.id, "session_date"),
    loadRecords(supabase, "appointments", child.id, "starts_at"),
    loadRecords(supabase, "uploaded_documents", child.id, "created_at"),
    canEdit(child, "therapy"), canEdit(child, "media"),
  ]);
  return (
    <div>
      <PageHeader title="Therapy" emoji="🩺" subtitle="Therapists, goals, session notes, home activities, appointments and documents in one place." />
      <div className="mb-5"><Alert>Therapists can be given their own access from the child profile → Sharing, with your explicit permission. You can revoke it anytime.</Alert></div>
      <TabPanels initial={tab ?? (add === "appointments" ? "calendar" : undefined)} tabs={[
        { value: "calendar", label: "Appointments", content: <div className="space-y-5"><Calendar appointments={appts as never} /><RecordManager moduleKey="appointments" childId={child.id} records={appts} canEdit={edit} autoOpen={add === "appointments"} /></div> },
        { value: "therapists", label: "Therapists & goals", content: <RecordManager moduleKey="therapists" childId={child.id} records={therapists} canEdit={edit} /> },
        { value: "sessions", label: "Sessions & home activities", content: <RecordManager moduleKey="sessions" childId={child.id} records={sessions} canEdit={edit} /> },
        { value: "documents", label: "Documents", content: <Documents childId={child.id} docs={docs as never} canEdit={editMedia} /> },
      ]} />
    </div>
  );
}
