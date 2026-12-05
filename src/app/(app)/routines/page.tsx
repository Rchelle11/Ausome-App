import { canEdit, getSession, requireChild } from "@/lib/session";
import { PageHeader } from "@/components/ui/server";
import { Routines } from "./Routines";

export const metadata = { title: "Daily Routine" };

export default async function RoutinesPage() {
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const since = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const [routines, logs, edit] = await Promise.all([
    supabase.from("daily_routines").select("id,name,routine_type,reminder_time,routine_tasks(id,title,icon,duration_min,position)").eq("child_id", child.id).eq("active", true).order("created_at"),
    supabase.from("routine_logs").select("routine_id,log_date,completed_task_ids,completed").eq("child_id", child.id).gte("log_date", since),
    canEdit(child, "routines"),
  ]);
  return (
    <div>
      <PageHeader title="Daily Routine" emoji="🗓️" subtitle="Visual schedules, First–Then boards and timers help children know what comes next." />
      <Routines childId={child.id} routines={(routines.data ?? []) as never} logs={(logs.data ?? []) as never} canEdit={edit} />
    </div>
  );
}
