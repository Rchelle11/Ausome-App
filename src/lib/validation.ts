import { z } from "zod";
import type { Field, ModuleConfig } from "@/lib/modules";

const emptyToNull = (v: unknown) => (v === "" || v === undefined ? null : v);

function fieldSchema(f: Field): z.ZodTypeAny {
  let s: z.ZodTypeAny;
  switch (f.type) {
    case "text":
      s = z.string().trim().max(500, "Too long");
      break;
    case "textarea":
      s = z.string().trim().max(5000, "Too long");
      break;
    case "date":
      s = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date");
      break;
    case "time":
      s = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Use a valid time");
      break;
    case "datetime":
      s = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Use a valid date and time");
      break;
    case "number":
    case "rating": {
      let n = z.coerce.number().int("Whole numbers only");
      if (f.min !== undefined) n = n.min(f.min, `Minimum ${f.min}`);
      if (f.max !== undefined) n = n.max(f.max, `Maximum ${f.max}`);
      s = n;
      break;
    }
    case "select": {
      const values = (f.options ?? []).map((o) => o.value) as [string, ...string[]];
      s = z.enum(values, { message: "Choose an option" });
      break;
    }
    case "checkbox":
      return z.preprocess((v) => v === true || v === "true" || v === "on", z.boolean());
    case "file":
      s = z.string().max(500);
      break;
  }
  if (f.required) {
    return z.preprocess(emptyToNull, s.refine((v) => v !== null && v !== "", "Required"));
  }
  return z.preprocess(emptyToNull, s.nullable());
}

export function buildSchema(mod: ModuleConfig) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of mod.fields) shape[f.name] = fieldSchema(f);
  return z.object(shape);
}

export const childSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  birthday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Birthday is required").refine((v) => new Date(v) <= new Date(), "Birthday can't be in the future"),
  gender: z.string().trim().max(40).optional().or(z.literal("")),
  developmental_history: z.string().max(5000).optional().or(z.literal("")),
  reported_diagnosis: z.string().max(500).optional().or(z.literal("")),
  communication_abilities: z.string().max(5000).optional().or(z.literal("")),
  developmental_goals: z.string().max(5000).optional().or(z.literal("")),
  parent_notes: z.string().max(5000).optional().or(z.literal("")),
  current_therapies: z.string().max(2000).optional().or(z.literal("")),
  pediatrician_name: z.string().max(200).optional().or(z.literal("")),
  pediatrician_contact: z.string().max(200).optional().or(z.literal("")),
});
export type ChildInput = z.infer<typeof childSchema>;
