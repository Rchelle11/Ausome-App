import { canEdit, getSession, requireChild } from "@/lib/session";
import { loadRecords } from "@/lib/data";
import { countByDay } from "@/lib/aggregate";
import { FOOD_PREFS } from "@/lib/modules";
import { formatDate } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/ui/server";
import { Alert, Badge } from "@/components/ui";
import { SimpleBar } from "@/components/charts";
import { RecordManager } from "@/components/records/RecordManager";
import { TabPanels } from "@/components/TabPanels";

export const metadata = { title: "Eating & Feeding" };
const PREF_TONE: Record<string, string> = { loves: "bg-pink", accepts: "bg-sage", exploring: "bg-sky", avoids: "bg-amber-50", not_introduced: "bg-gray-100" };

export default async function FeedingPage({ searchParams }: { searchParams: Promise<{ add?: string; tab?: string }> }) {
  const { add, tab } = await searchParams;
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const [meals, foods, allergies, edit, editHealth] = await Promise.all([
    loadRecords(supabase, "feeding_observations", child.id, "occurred_at"),
    loadRecords(supabase, "food_records", child.id, "created_at"),
    supabase.from("child_medical_records").select("*").eq("child_id", child.id).eq("record_type", "allergy").order("created_at", { ascending: false }),
    canEdit(child, "feeding"), canEdit(child, "health"),
  ]);
  const week = countByDay(meals, "occurred_at", 7, "meal_type");
  const weekMeals = meals.filter((m) => Date.parse(String(m.occurred_at)) > Date.now() - 7 * 86400000);
  const newFoods = meals.filter((m) => m.new_foods).slice(0, 12);
  const allergyRows = (allergies.data ?? []) as (Record<string, unknown> & { id: string })[];

  return (
    <div>
      <PageHeader title="Eating & Feeding" emoji="🍽️" subtitle="Low-pressure mealtime tracking. LittleSteps never recommends restrictive diets — talk to your pediatrician about nutrition concerns." />
      {allergyRows.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl bg-red-50 p-3 text-sm">
          <span className="font-semibold text-red-800">Allergies:</span>
          {allergyRows.map((a) => <Badge key={a.id} tone="red">{String(a.title)} · {a.allergy_confirmation === "medically_confirmed" ? "medically confirmed" : "parent-reported"}</Badge>)}
        </div>
      )}
      <TabPanels initial={tab ?? (add === "meals" ? "meals" : undefined)} tabs={[
        { value: "meals", label: "Meals & drinks", content: <RecordManager moduleKey="meals" childId={child.id} records={meals} canEdit={edit} autoOpen={add === "meals"} /> },
        { value: "foods", label: "Food preferences", content: (
          <div className="space-y-5">
            <div className="grid gap-3 md:grid-cols-5">
              {FOOD_PREFS.map((p) => {
                const items = foods.filter((f) => f.preference === p.value);
                return (
                  <div key={p.value} className={`rounded-2xl p-3 ${PREF_TONE[p.value]}`}>
                    <p className="mb-2 text-sm font-semibold">{p.label} <span className="text-muted">({items.length})</span></p>
                    <ul className="space-y-1 text-sm">{items.map((f) => <li key={f.id}>{String(f.food_name)}</li>)}</ul>
                  </div>
                );
              })}
            </div>
            <RecordManager moduleKey="foods" childId={child.id} records={foods} canEdit={edit} title="Manage foods" />
          </div>
        ) },
        { value: "overview", label: "Weekly overview", content: (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="Meals this week" value={weekMeals.length} tone="bg-pink" />
              <StatCard label="New foods tried" value={weekMeals.filter((m) => m.new_foods).length} tone="bg-sage" />
              <StatCard label="Independent meals" value={weekMeals.filter((m) => m.independence === "independent").length} tone="bg-sky" />
              <StatCard label="Avg duration" value={weekMeals.some((m) => m.duration_min) ? `${Math.round(weekMeals.reduce((s, m) => s + (Number(m.duration_min) || 0), 0) / weekMeals.filter((m) => m.duration_min).length)} min` : "—"} />
            </div>
            <div className="card"><h3 className="h2 mb-3">Meals per day</h3>
              <SimpleBar data={week} xKey="day" stacked bars={[{ key: "breakfast", label: "Breakfast" }, { key: "lunch", label: "Lunch" }, { key: "dinner", label: "Dinner" }, { key: "snack", label: "Snack" }, { key: "drink", label: "Drink" }]} /></div>
            <div className="card"><h3 className="h2 mb-3">Food acceptance timeline</h3>
              {newFoods.length === 0 ? <p className="text-sm text-muted">Log new foods in a meal to build this timeline.</p> : (
                <ol className="relative space-y-3 border-l-2 border-sage pl-5">{newFoods.map((m) => (
                  <li key={m.id} className="text-sm"><p className="font-medium">{String(m.new_foods)}</p><p className="text-xs text-muted">{formatDate(String(m.occurred_at))}{m.foods_accepted ? ` · accepted: ${m.foods_accepted}` : ""}</p></li>
                ))}</ol>
              )}
            </div>
          </div>
        ) },
        { value: "allergies", label: "Allergies", content: (
          <div className="space-y-3">
            <Alert>Keep parent-reported and medically confirmed allergies separate. In an allergic emergency (difficulty breathing, swelling of face or lips), call 911 or go to the nearest emergency room immediately.</Alert>
            <RecordManager moduleKey="allergies" childId={child.id} records={allergyRows} canEdit={editHealth} presets={{ record_type: "allergy" }} title="Allergy records" addLabel="Add allergy" />
          </div>
        ) },
      ]} />
    </div>
  );
}
