"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Star } from "lucide-react";
import type { Field, ModuleConfig } from "@/lib/modules";
import { buildSchema } from "@/lib/validation";
import { saveRecord } from "@/lib/actions/records";
import { cn, toLocalInput, todayISO } from "@/lib/utils";
import { Alert, Spinner, useToast } from "@/components/ui";
import { FileInput } from "./media";

type Values = Record<string, unknown>;

function initialValue(f: Field, record?: Values) {
  const v = record?.[f.name];
  if (v !== undefined && v !== null) {
    if (f.type === "datetime") return toLocalInput(String(v));
    if (f.type === "time") return String(v).slice(0, 5);
    return v;
  }
  if (f.default === "now") return toLocalInput(new Date().toISOString());
  if (f.default === "today") return todayISO();
  if (f.default !== undefined) return f.default;
  return f.type === "checkbox" ? false : "";
}

export function RecordForm({ mod, childId, record, presets, onDone, onCancel }: {
  mod: ModuleConfig; childId: string; record?: Values; presets?: Values; onDone: () => void; onCancel: () => void;
}) {
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const defaults: Values = {};
  for (const f of mod.fields) defaults[f.name] = initialValue(f, record ?? presets);

  // client-side validation mirrors the server schema; datetime inputs are local time strings
  const schema = buildSchema(mod);
  const { register, handleSubmit, control, formState: { errors, isSubmitting }, setError } = useForm<Values>({
    defaultValues: defaults,
    resolver: zodResolver(schema as never) as never,
  });

  const onSubmit = async (values: Values) => {
    setServerError(null);
    const payload: Values = {};
    for (const f of mod.fields) {
      let v = values[f.name];
      if (f.type === "datetime" && typeof v === "string" && v) v = new Date(v).toISOString();
      payload[f.name] = v;
    }
    const res = await saveRecord(mod.key, childId, payload, record?.id as string | undefined);
    if (!res.ok) {
      setServerError(res.error);
      Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => setError(k, { message: m }));
      return;
    }
    toast(record ? "Saved changes" : `Added ${mod.singular}`);
    onDone();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {mod.description && <Alert>{mod.description}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        {mod.fields.map((f) => {
          const err = errors[f.name]?.message as string | undefined;
          const id = `f-${mod.key}-${f.name}`;
          return (
            <div key={f.name} className={cn(f.wide || f.type === "textarea" || f.type === "file" ? "sm:col-span-2" : "")}>
              {f.type === "checkbox" ? (
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input id={id} type="checkbox" className="h-5 w-5 accent-[#9b83c9]" {...register(f.name)} />
                  {f.label}
                </label>
              ) : (
                <>
                  <label htmlFor={id} className="label">{f.label}{f.required && <span className="text-lavender"> *</span>}</label>
                  {f.type === "textarea" && <textarea id={id} rows={3} className="input" placeholder={f.placeholder} {...register(f.name)} />}
                  {(f.type === "text" || f.type === "date" || f.type === "time" || f.type === "number") && (
                    <input id={id} type={f.type} className="input" placeholder={f.placeholder} min={f.min} max={f.max} {...register(f.name)} />
                  )}
                  {f.type === "datetime" && <input id={id} type="datetime-local" className="input" {...register(f.name)} />}
                  {f.type === "select" && (
                    <select id={id} className="input" {...register(f.name)}>
                      <option value="">Choose…</option>
                      {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  )}
                  {f.type === "rating" && (
                    <Controller control={control} name={f.name} render={({ field }) => (
                      <div className="flex gap-1" role="radiogroup" aria-label={f.label}>
                        {Array.from({ length: (f.max ?? 5) - (f.min ?? 1) + 1 }, (_, i) => i + (f.min ?? 1)).map((n) => (
                          <button key={n} type="button" role="radio" aria-checked={Number(field.value) === n} aria-label={`${n}`}
                            onClick={() => field.onChange(Number(field.value) === n ? "" : n)}
                            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-lavender-soft">
                            <Star className={cn("h-6 w-6", Number(field.value) >= n ? "fill-lavender text-lavender" : "text-[#d9d2e8]")} />
                          </button>
                        ))}
                      </div>
                    )} />
                  )}
                  {f.type === "file" && (
                    <Controller control={control} name={f.name} render={({ field }) => (
                      <FileInput childId={childId} area={mod.uploadArea ?? mod.area} accept={f.accept} value={(field.value as string) || null} onChange={(p) => field.onChange(p ?? "")} />
                    )} />
                  )}
                </>
              )}
              {f.help && <p className="mt-1 text-xs text-muted">{f.help}</p>}
              {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
            </div>
          );
        })}
      </div>
      {serverError && <Alert tone="danger">{serverError}</Alert>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={isSubmitting}>{isSubmitting && <Spinner />}Save</button>
      </div>
    </form>
  );
}
