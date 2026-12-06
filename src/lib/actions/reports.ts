"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./records";
import { isBasicReport } from "@/lib/reports";

const schema = z.object({
  childId: z.string().uuid(),
  type: z.string().max(40),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sections: z.array(z.string().max(200)).max(50),
});

/** Records that a report was exported (history + audit log). */
export async function recordReportExport(input: z.infer<typeof schema>): Promise<ActionResult> {
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid report" };
  const supabase = await createClient();
  if (!isBasicReport(p.data.type)) {
    const { data: plus } = await supabase.rpc("plus_access");
    if (plus !== true) return { ok: false, error: "This report is part of LittleSteps Plus. Upgrade to unlock advanced reports." };
  }
  const { error } = await supabase.from("reports").insert({ child_id: p.data.childId, report_type: p.data.type, start_date: p.data.start, end_date: p.data.end, summary: { sections: p.data.sections } });
  if (error) return { ok: false, error: error.message.includes("row-level") ? "You don't have permission to create reports for this child." : error.message };
  await supabase.rpc("log_event", { p_action: "report.exported", p_child: p.data.childId, p_details: { type: p.data.type, start: p.data.start, end: p.data.end } });
  revalidatePath("/reports");
  return { ok: true };
}

export async function deleteReport(id: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid report" };
  const supabase = await createClient();
  const { error } = await supabase.from("reports").delete().eq("id", id);
  if (error) return { ok: false, error: "Could not delete." };
  revalidatePath("/reports");
  return { ok: true };
}
