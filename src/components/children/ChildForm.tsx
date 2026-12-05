"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { childSchema, type ChildInput } from "@/lib/validation";
import { createChild, updateChild } from "@/lib/actions/children";
import { Alert, Spinner, useToast } from "@/components/ui";

const FIELDS: { name: keyof ChildInput; label: string; type?: "textarea" | "date"; help?: string }[] = [
  { name: "name", label: "Child's name" },
  { name: "birthday", label: "Birthday", type: "date" },
  { name: "gender", label: "Gender (optional)" },
  { name: "reported_diagnosis", label: "Parent-reported diagnosis (optional)", help: "Only if a professional has given one. LittleSteps never diagnoses." },
  { name: "communication_abilities", label: "Communication abilities", type: "textarea", help: "e.g. uses some words, points, signs, picture cards, AAC" },
  { name: "developmental_history", label: "Developmental history", type: "textarea" },
  { name: "developmental_goals", label: "Developmental goals", type: "textarea" },
  { name: "current_therapies", label: "Current therapies", type: "textarea" },
  { name: "pediatrician_name", label: "Pediatrician" },
  { name: "pediatrician_contact", label: "Pediatrician contact" },
  { name: "parent_notes", label: "Important parent notes", type: "textarea" },
];

export function ChildForm({ child }: { child?: Partial<ChildInput> & { id: string } }) {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const defaults = Object.fromEntries(FIELDS.map((f) => [f.name, (child?.[f.name] as string | null) ?? ""])) as ChildInput;
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ChildInput>({ resolver: zodResolver(childSchema), defaultValues: defaults });

  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => {
      setError(null);
      if (child) {
        const res = await updateChild(child.id, v);
        if (!res.ok) return setError(res.error);
        toast("Profile updated");
        router.refresh();
      } else {
        const res = await createChild(v);
        if (!res.ok) return setError(res.error);
        toast(`Welcome, ${v.name}!`);
        router.push(`/children/${res.data!.id}`);
        router.refresh();
      }
    })}>
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.name} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
            <label className="label" htmlFor={`c-${f.name}`}>{f.label}{(f.name === "name" || f.name === "birthday") && <span className="text-lavender"> *</span>}</label>
            {f.type === "textarea" ? <textarea id={`c-${f.name}`} rows={3} className="input" {...register(f.name)} /> : <input id={`c-${f.name}`} type={f.type ?? "text"} className="input" {...register(f.name)} />}
            {f.help && <p className="mt-1 text-xs text-muted">{f.help}</p>}
            {errors[f.name] && <p className="mt-1 text-xs text-red-600">{errors[f.name]?.message}</p>}
          </div>
        ))}
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex justify-end"><button className="btn-primary" disabled={isSubmitting}>{isSubmitting && <Spinner />}{child ? "Save profile" : "Create profile"}</button></div>
    </form>
  );
}
