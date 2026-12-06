"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Bell, Check, Pause, Pencil, Play, Plus, RotateCcw, Timer, Trash2, X } from "lucide-react";
import { saveRoutine, deleteRoutine, logRoutine, createReminder, type RoutineInput } from "@/lib/actions/routines";
import { Alert, Badge, ConfirmButton, EmptyState, Modal, Spinner, useToast } from "@/components/ui";
import { cn, todayISO } from "@/lib/utils";

type Task = { id: string; title: string; icon: string | null; duration_min: number | null; position: number };
type Routine = { id: string; name: string; routine_type: "schedule" | "first_then"; reminder_time: string | null; routine_tasks: Task[] };
type Log = { routine_id: string; log_date: string; completed_task_ids: string[]; completed: boolean };

const PRESETS: [string, string, number][] = [
  ["Wake up", "🌅", 5], ["Brush teeth", "🪥", 3], ["Take a bath", "🛁", 15], ["Get dressed", "👕", 10], ["Breakfast", "🍳", 20], ["School", "🏫", 0],
  ["Therapy", "🩺", 0], ["Play", "🧸", 30], ["Lunch", "🍚", 20], ["Nap", "😴", 60], ["Dinner", "🍲", 25], ["Bedtime", "🌙", 10],
  ["Wash hands", "🧼", 2], ["Toilet", "🚽", 5], ["Read a book", "📖", 10], ["Go outside", "🌳", 20],
];

function TimerWidget({ minutes }: { minutes: number }) {
  const [left, setLeft] = useState(minutes * 60);
  const [running, setRunning] = useState(false);
  const ref = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (!running) return;
    ref.current = setInterval(() => setLeft((l) => {
      if (l <= 1) { setRunning(false); if ("vibrate" in navigator) navigator.vibrate?.(400); return 0; }
      return l - 1;
    }), 1000);
    return () => { if (ref.current) clearInterval(ref.current); };
  }, [running]);
  const pct = minutes ? left / (minutes * 60) : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-16 w-16" role="timer" aria-label={`${Math.ceil(left / 60)} minutes left`}>
        <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#EEE8F7" strokeWidth="5" /><circle cx="18" cy="18" r="15.5" fill="none" stroke="#9B83C9" strokeWidth="5" strokeDasharray={`${pct * 97.4} 97.4`} strokeLinecap="round" /></svg>
        <span className="absolute inset-0 flex items-center justify-center text-xs font-bold">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>
      </div>
      <button className="btn-soft h-10 w-10 px-0" aria-label={running ? "Pause timer" : "Start timer"} onClick={() => setRunning(!running)}>{running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
      <button className="btn-ghost h-10 w-10 px-0" aria-label="Reset timer" onClick={() => { setRunning(false); setLeft(minutes * 60); }}><RotateCcw className="h-4 w-4" /></button>
      {left === 0 && <Badge tone="sage">Time&apos;s up!</Badge>}
    </div>
  );
}

function Builder({ initial, onSave, onCancel }: { initial?: Routine; onSave: (v: RoutineInput) => Promise<string | null>; onCancel: () => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [type, setType] = useState<"schedule" | "first_then">(initial?.routine_type ?? "schedule");
  const [reminder, setReminder] = useState(initial?.reminder_time?.slice(0, 5) ?? "");
  const [tasks, setTasks] = useState<{ title: string; icon: string | null; duration_min: number | null }[]>(initial?.routine_tasks.sort((a, b) => a.position - b.position).map(({ title, icon, duration_min }) => ({ title, icon, duration_min })) ?? []);
  const [custom, setCustom] = useState({ title: "", icon: "⭐", duration: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const move = (i: number, d: number) => setTasks((t) => { const c = [...t]; const [x] = c.splice(i, 1); c.splice(i + d, 0, x); return c; });
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(await onSave({ name, routine_type: type, reminder_time: reminder || null, tasks })); setBusy(false); }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2"><label className="label" htmlFor="r-name">Name</label><input id="r-name" required className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Morning routine" /></div>
        <div><label className="label" htmlFor="r-type">Type</label><select id="r-type" className="input" value={type} onChange={(e) => setType(e.target.value as never)}><option value="schedule">Picture schedule</option><option value="first_then">First–Then board</option></select></div>
        <div><label className="label" htmlFor="r-rem">Daily reminder (optional)</label><input id="r-rem" type="time" className="input" value={reminder} onChange={(e) => setReminder(e.target.value)} /></div>
      </div>
      {type === "first_then" && <Alert>A First–Then board shows two steps: something to do first, then something your child looks forward to.</Alert>}
      <div>
        <p className="label">Steps ({tasks.length})</p>
        {tasks.length === 0 ? <p className="text-sm text-muted">Tap a picture card below to add steps.</p> : (
          <ol className="space-y-2">{tasks.map((t, i) => (
            <li key={i} className="flex items-center gap-2 rounded-2xl bg-cream p-2">
              <span className="text-2xl" aria-hidden>{t.icon}</span>
              <input className="input min-h-9 flex-1" value={t.title} aria-label={`Step ${i + 1} title`} onChange={(e) => setTasks((ts) => ts.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} />
              <input className="input min-h-9 w-20" type="number" min={0} max={600} placeholder="min" aria-label="Minutes" value={t.duration_min ?? ""} onChange={(e) => setTasks((ts) => ts.map((x, j) => j === i ? { ...x, duration_min: e.target.value ? Number(e.target.value) : null } : x))} />
              <button type="button" className="btn-ghost h-9 min-h-0 w-9 px-0" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
              <button type="button" className="btn-ghost h-9 min-h-0 w-9 px-0" disabled={i === tasks.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
              <button type="button" className="btn-ghost h-9 min-h-0 w-9 px-0 text-red-600" onClick={() => setTasks((ts) => ts.filter((_, j) => j !== i))} aria-label="Remove step"><X className="h-4 w-4" /></button>
            </li>
          ))}</ol>
        )}
      </div>
      <div>
        <p className="label">Picture cards</p>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {PRESETS.map(([title, icon, dur]) => (
            <button type="button" key={title} onClick={() => setTasks((t) => [...t, { title, icon, duration_min: dur || null }])} className="flex flex-col items-center gap-1 rounded-2xl bg-lavender-soft/60 p-2 text-[11px] font-medium hover:bg-lavender-soft"><span className="text-2xl" aria-hidden>{icon}</span>{title}</button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input className="input w-16 text-center" maxLength={8} value={custom.icon} onChange={(e) => setCustom({ ...custom, icon: e.target.value })} aria-label="Custom icon" />
          <input className="input flex-1" placeholder="Custom step" value={custom.title} onChange={(e) => setCustom({ ...custom, title: e.target.value })} aria-label="Custom step" />
          <button type="button" className="btn-soft" disabled={!custom.title.trim()} onClick={() => { setTasks((t) => [...t, { title: custom.title.trim(), icon: custom.icon || "⭐", duration_min: null }]); setCustom({ title: "", icon: "⭐", duration: "" }); }}><Plus className="h-4 w-4" />Add</button>
        </div>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button><button className="btn-primary" disabled={busy}>{busy && <Spinner />}Save routine</button></div>
    </form>
  );
}

export function Routines({ childId, routines, logs, canEdit }: { childId: string; routines: Routine[]; logs: Log[]; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Routine | "new" | null>(null);
  const [activeId, setActiveId] = useState<string | null>(routines[0]?.id ?? null);
  const today = todayISO();
  const active = routines.find((r) => r.id === activeId) ?? null;
  const todayLog = logs.find((l) => l.routine_id === activeId && l.log_date === today);
  const [done, setDone] = useState<string[]>(todayLog?.completed_task_ids ?? []);
  useEffect(() => { setDone(logs.find((l) => l.routine_id === activeId && l.log_date === today)?.completed_task_ids ?? []); }, [activeId, logs, today]);
  const tasks = useMemo(() => [...(active?.routine_tasks ?? [])].sort((a, b) => a.position - b.position), [active]);
  const current = tasks.find((t) => !done.includes(t.id));

  const toggle = async (taskId: string) => {
    if (!active || !canEdit) return;
    const next = done.includes(taskId) ? done.filter((d) => d !== taskId) : [...done, taskId];
    setDone(next);
    const r = await logRoutine(childId, active.id, today, next, next.length === tasks.length);
    if (!r.ok) toast(r.error, "error");
    else if (next.length === tasks.length) toast("Routine complete! 🎉");
  };

  const streak = (rid: string) => { let n = 0; for (let i = 0; i < 60; i++) { const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10); if (logs.some((l) => l.routine_id === rid && l.log_date === d && l.completed)) n++; else if (i > 0) break; } return n; };

  if (!routines.length && editing === null) {
    return <EmptyState icon="🗓️" title="No routines yet" hint="Create a picture schedule or a First–Then board to help your child know what comes next." action={canEdit ? <button className="btn-primary" onClick={() => setEditing("new")}><Plus className="h-4 w-4" />Create routine</button> : undefined} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {routines.map((r) => (
          <button key={r.id} onClick={() => setActiveId(r.id)} className={cn("rounded-full px-4 py-2 text-sm font-medium", r.id === activeId ? "bg-lavender-strong text-white" : "bg-white")}>
            {r.routine_type === "first_then" ? "➡️ " : ""}{r.name}
          </button>
        ))}
        {canEdit && <button className="btn-soft min-h-9" onClick={() => setEditing("new")}><Plus className="h-4 w-4" />New routine</button>}
      </div>

      {active && (
        <div className="card">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2 className="h2 flex-1">{active.name}</h2>
            {streak(active.id) > 0 && <Badge tone="sage">🔥 {streak(active.id)} day streak</Badge>}
            {active.reminder_time && <Badge tone="sky"><Bell className="h-3 w-3" />{active.reminder_time.slice(0, 5)}</Badge>}
            {canEdit && active.reminder_time && <button className="btn-ghost min-h-9 text-xs" onClick={async () => {
              const [h, m] = active.reminder_time!.split(":").map(Number); const due = new Date(); due.setHours(h, m, 0, 0); if (due < new Date()) due.setDate(due.getDate() + 1);
              const r = await createReminder(childId, `Time for: ${active.name}`, due.toISOString()); toast(r.ok ? "Reminder added to your dashboard" : r.error, r.ok ? "success" : "error");
            }}><Bell className="h-4 w-4" />Remind me</button>}
            {canEdit && <button className="btn-ghost min-h-9" onClick={() => setEditing(active)}><Pencil className="h-4 w-4" />Edit</button>}
            {canEdit && <ConfirmButton className="btn-ghost min-h-9 text-red-600" message="Delete this routine and its history?" onConfirm={async () => { await deleteRoutine(childId, active.id); setActiveId(null); router.refresh(); }}><Trash2 className="h-4 w-4" /></ConfirmButton>}
          </div>

          {active.routine_type === "first_then" && tasks.length === 2 ? (
            <div className="grid grid-cols-2 gap-4">
              {tasks.map((t, i) => (
                <button key={t.id} onClick={() => toggle(t.id)} className={cn("flex aspect-square flex-col items-center justify-center gap-2 rounded-3xl border-4 p-4 transition", done.includes(t.id) ? "border-[#7FB08A] bg-sage" : i === 0 ? "border-lavender bg-lavender-soft" : "border-pink bg-pink/50")}>
                  <span className="text-sm font-bold uppercase tracking-wide text-muted">{i === 0 ? "First" : "Then"}</span>
                  <span className="text-6xl" aria-hidden>{t.icon}</span>
                  <span className="text-lg font-bold">{t.title}</span>
                  {done.includes(t.id) && <Check className="h-6 w-6 text-[#3f6b4a]" />}
                </button>
              ))}
            </div>
          ) : (
            <>
              {current && (
                <div className="mb-4 flex flex-col items-center gap-3 rounded-3xl bg-lavender-soft p-5 sm:flex-row">
                  <span className="text-6xl" aria-hidden>{current.icon}</span>
                  <div className="flex-1 text-center sm:text-left"><p className="text-xs font-semibold uppercase text-muted">Now</p><p className="text-2xl font-bold">{current.title}</p></div>
                  {current.duration_min ? <TimerWidget key={current.id} minutes={current.duration_min} /> : <Timer className="h-6 w-6 text-muted" aria-hidden />}
                </div>
              )}
              <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {tasks.map((t, i) => (
                  <li key={t.id}>
                    <button onClick={() => toggle(t.id)} disabled={!canEdit} aria-pressed={done.includes(t.id)} className={cn("relative flex w-full flex-col items-center gap-1 rounded-2xl border-2 p-3 text-center transition", done.includes(t.id) ? "border-[#7FB08A] bg-sage opacity-70" : t.id === current?.id ? "border-lavender bg-white shadow-md" : "border-transparent bg-white")}>
                      <span className="absolute left-2 top-1 text-[10px] text-muted">{i + 1}</span>
                      <span className="text-4xl" aria-hidden>{t.icon}</span>
                      <span className="text-sm font-semibold">{t.title}</span>
                      {t.duration_min ? <span className="text-[11px] text-muted">{t.duration_min} min</span> : null}
                      {done.includes(t.id) && <Check className="absolute right-2 top-2 h-4 w-4 text-[#3f6b4a]" />}
                    </button>
                  </li>
                ))}
              </ol>
              {!current && tasks.length > 0 && <p className="mt-4 text-center text-lg font-semibold">All done today! 🎉</p>}
            </>
          )}

          <div className="mt-5 border-t border-line pt-4">
            <p className="mb-2 text-sm font-semibold">Last 14 days</p>
            <div className="flex gap-1">
              {Array.from({ length: 14 }, (_, i) => {
                const d = new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10);
                const l = logs.find((x) => x.routine_id === active.id && x.log_date === d);
                return <div key={d} title={`${d}: ${l ? (l.completed ? "completed" : `${l.completed_task_ids.length} steps`) : "no log"}`} className={cn("h-8 flex-1 rounded-md", l?.completed ? "bg-[#7FB08A]" : l ? "bg-sage" : "bg-[#f1edf7]")} />;
              })}
            </div>
          </div>
        </div>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "New routine" : "Edit routine"} wide>
        <Builder initial={editing && editing !== "new" ? editing : undefined} onCancel={() => setEditing(null)} onSave={async (v) => {
          const r = await saveRoutine(childId, v, editing && editing !== "new" ? editing.id : undefined);
          if (!r.ok) return r.error;
          toast("Routine saved"); setEditing(null); router.refresh(); return null;
        }} />
      </Modal>
    </div>
  );
}
