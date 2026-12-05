"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./records";

const CATS = ["food", "drinks", "emotions", "activities", "people", "places", "help", "break", "toilet", "pain", "yes", "no", "custom"] as const;
const tileSchema = z.object({
  category: z.enum(CATS),
  label_en: z.string().trim().min(1, "Label required").max(40),
  label_fil: z.string().trim().max(40).nullable().optional(),
  phrase_en: z.string().trim().max(200).nullable().optional(),
  phrase_fil: z.string().trim().max(200).nullable().optional(),
  icon: z.string().trim().max(16).nullable().optional(),
  image_path: z.string().max(500).nullable().optional(),
  audio_path: z.string().max(500).nullable().optional(),
});

export async function saveTile(childId: string, input: z.infer<typeof tileSchema>, id?: string): Promise<ActionResult> {
  const parsed = tileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  for (const p of [parsed.data.image_path, parsed.data.audio_path]) if (p && !p.startsWith(`${childId}/`)) return { ok: false, error: "Invalid file" };
  const supabase = await createClient();
  const values = Object.fromEntries(Object.entries(parsed.data).map(([k, v]) => [k, v === "" ? null : v]));
  const { error } = id
    ? await supabase.from("aac_tiles").update(values).eq("id", id).eq("child_id", childId)
    : await supabase.from("aac_tiles").insert({ ...values, child_id: childId, position: 100 });
  if (error) return { ok: false, error: error.message.includes("row-level") ? "You don't have permission to edit this board." : error.message };
  revalidatePath("/communication");
  return { ok: true };
}

export async function deleteTile(childId: string, id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("aac_tiles").delete().eq("id", id).eq("child_id", childId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/communication");
  return { ok: true };
}
