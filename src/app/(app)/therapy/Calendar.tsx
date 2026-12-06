"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn, formatDateTime } from "@/lib/utils";

type Appt = { id: string; title: string; starts_at: string; provider: string | null };

export function Calendar({ appointments }: { appointments: Appt[] }) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [sel, setSel] = useState<string | null>(null);
  const year = cursor.getFullYear(), month = cursor.getMonth();
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const byDay = new Map<string, Appt[]>();
  for (const a of appointments) { const k = key(new Date(a.starts_at)); byDay.set(k, [...(byDay.get(k) ?? []), a]); }
  const today = key(new Date());
  const selected = sel ? byDay.get(sel) ?? [] : [];
  return (
    <div className="card">
      <div className="mb-3 flex items-center justify-between">
        <button className="btn-ghost h-10 w-10 px-0" aria-label="Previous month" onClick={() => setCursor(new Date(year, month - 1, 1))}><ChevronLeft className="h-5 w-5" /></button>
        <p className="font-semibold">{cursor.toLocaleDateString("en-PH", { month: "long", year: "numeric" })}</p>
        <button className="btn-ghost h-10 w-10 px-0" aria-label="Next month" onClick={() => setCursor(new Date(year, month + 1, 1))}><ChevronRight className="h-5 w-5" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d}>{d}</div>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: first }).map((_, i) => <div key={`e${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const k = `${year}-${month}-${i + 1}`;
          const has = byDay.get(k);
          return (
            <button key={k} onClick={() => setSel(k)} className={cn("flex aspect-square flex-col items-center justify-center rounded-xl text-sm", sel === k ? "bg-lavender-strong text-white" : k === today ? "bg-lavender-soft" : "hover:bg-cream")}>
              {i + 1}{has && <span className={cn("mt-0.5 h-1.5 w-1.5 rounded-full", sel === k ? "bg-white" : "bg-[#E89AB5]")} aria-label={`${has.length} appointment(s)`} />}
            </button>
          );
        })}
      </div>
      {sel && <div className="mt-3 space-y-2">{selected.length ? selected.map((a) => <div key={a.id} className="rounded-xl bg-cream p-2 text-sm"><p className="font-medium">{a.title}</p><p className="text-xs text-muted">{formatDateTime(a.starts_at)}{a.provider ? ` · ${a.provider}` : ""}</p></div>) : <p className="text-sm text-muted">No appointments this day.</p>}</div>}
    </div>
  );
}
