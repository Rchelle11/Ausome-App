import { canEdit, getSession, requireChild } from "@/lib/session";
import { loadRecords } from "@/lib/data";
import { MILESTONE_CATEGORIES, MILESTONE_STATUS } from "@/lib/modules";
import { lastNMonths, monthLabel } from "@/lib/aggregate";
import { ageFromBirthday, formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui/server";
import { Alert, ProgressBar } from "@/components/ui";
import { SimpleBar } from "@/components/charts";
import { RecordManager } from "@/components/records/RecordManager";
import { TabPanels } from "@/components/TabPanels";
import { TemplatePicker } from "./TemplatePicker";
import { CategoryCards, StateLegend } from "@/components/development/CategoryCards";

export const metadata = { title: "Milestones" };

const STATUS_COLORS: Record<string, string> = { not_yet: "#D9D2E8", emerging: "#E8B86D", with_support: "#6FA3CF", independent: "#7FB08A" };

export default async function MilestonesPage({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const { add } = await searchParams;
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const [milestones, history, edit] = await Promise.all([
    loadRecords(supabase, "developmental_milestones", child.id, "updated_at"),
    loadRecords(supabase, "milestone_observations", child.id, "created_at", { select: "id,status,previous_status,observed_on,created_at,notes,source,developmental_milestones(title,category)", limit: 300 }),
    canEdit(child, "milestones"),
  ]);

  const byCategory = MILESTONE_CATEGORIES.map((c) => {
    const row: Record<string, string | number> = { category: c.label.split(" ")[0].replace(/&|,/g, "") };
    for (const s of MILESTONE_STATUS) row[s.value] = milestones.filter((m) => m.category === c.value && m.status === s.value).length;
    return row;
  });
  const months = lastNMonths(6);
  const monthly = months.map((m) => {
    const row: Record<string, string | number> = { month: monthLabel(m) };
    for (const s of MILESTONE_STATUS.slice(1)) row[s.value] = history.filter((h) => String(h.created_at).startsWith(m) && h.status === s.value).length;
    return row;
  });
  const obsByCategory: Record<string, number> = {};
  for (const h of history) {
    const cat = (h.developmental_milestones as { category?: string } | null)?.category;
    if (cat) obsByCategory[cat] = (obsByCategory[cat] ?? 0) + 1;
  }
  const thisMonth = history.filter((h) => String(h.created_at).startsWith(months[5]));

  const tabs = [
    { value: "track", label: "My milestones", content: <RecordManager moduleKey="milestones" childId={child.id} records={milestones} canEdit={edit} autoOpen={add === "milestones"} /> },
    { value: "progress", label: "Progress", content: (
      <div className="space-y-6">
        <div className="grid gap-3 md:grid-cols-2">
          {MILESTONE_CATEGORIES.map((c) => {
            const items = milestones.filter((m) => m.category === c.value);
            const progressed = items.filter((m) => m.status !== "not_yet").length;
            return <div key={c.value} className="card p-4"><p className="mb-2 text-sm font-semibold">{c.label}</p><ProgressBar value={progressed} max={Math.max(items.length, 1)} label={`${progressed} of ${items.length} observed at least emerging`} /></div>;
          })}
        </div>
        <div className="card"><h3 className="h2 mb-3">Status by category</h3>
          <SimpleBar data={byCategory} xKey="category" stacked bars={MILESTONE_STATUS.map((s) => ({ key: s.value, label: s.label, color: STATUS_COLORS[s.value] }))} height={280} /></div>
        <div className="card"><h3 className="h2 mb-1">Monthly summary</h3><p className="mb-3 text-xs text-muted">Status updates recorded each month</p>
          <SimpleBar data={monthly} xKey="month" bars={MILESTONE_STATUS.slice(1).map((s) => ({ key: s.value, label: s.label, color: STATUS_COLORS[s.value] }))} />
          <p className="mt-3 text-sm">This month: <strong>{thisMonth.length}</strong> update{thisMonth.length === 1 ? "" : "s"} recorded, including <strong>{thisMonth.filter((h) => h.status === "independent").length}</strong> marked independent.</p>
        </div>
      </div>
    ) },
    { value: "history", label: "Achievement history", content: (
      <div className="card">
        {history.length === 0 ? <p className="text-sm text-muted">Status changes will appear here automatically.</p> : (
          <ol className="relative space-y-4 border-l-2 border-lavender-soft pl-5">
            {history.map((h) => {
              const m = h.developmental_milestones as { title: string } | null;
              return (
                <li key={h.id} className="relative">
                  <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full" style={{ background: STATUS_COLORS[String(h.status)] }} aria-hidden />
                  <p className="text-sm font-medium">{m?.title}</p>
                  <p className="text-xs text-muted">{h.previous_status ? `${String(h.previous_status).replace(/_/g, " ")} → ` : ""}{String(h.status).replace(/_/g, " ")} · {formatDate(String(h.observed_on))} · {h.source === "clinician" ? "Clinician entry" : "Parent observation"}</p>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    ) },
  ];

  return (
    <div>
      <PageHeader title="Milestones" emoji="🌟" mascot="bear" mood="celebrate" subtitle={`Track ${child.name}'s skills at their own pace. Statuses: not yet observed, emerging, with support, independent.`}
        actions={edit ? <TemplatePicker childId={child.id} existing={milestones.map((m) => String(m.title))} ageMonths={ageFromBirthday(child.birthday).months} /> : undefined} />
      <div className="mb-5"><Alert>Milestone tracking is <strong>developmental monitoring</strong> — it is different from standardised screening or diagnosis by a professional. There is no score. If you have concerns, or notice your child losing skills, talk to your pediatrician.</Alert></div>
      <section className="mb-6" aria-labelledby="areas">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <h2 id="areas" className="h2 whitespace-nowrap">Development areas</h2>
          <StateLegend />
        </div>
        <CategoryCards milestones={milestones} observations={obsByCategory} href="/milestones#tabs" />
      </section>
      <div id="tabs"><TabPanels tabs={tabs} /></div>
    </div>
  );
}
