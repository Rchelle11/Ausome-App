/** Small pure helpers to turn records into chart rows. */

export function lastNDays(n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

export function dayLabel(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-PH", { month: "short", day: "numeric" });
}

export function monthKey(iso: string) {
  return iso.slice(0, 7);
}

export function monthLabel(key: string) {
  return new Date(key + "-01T00:00:00").toLocaleDateString("en-PH", { month: "short", year: "2-digit" });
}

export function lastNMonths(n: number): string[] {
  const out: string[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

/** Count records per day (local ISO date of `field`) for the last n days, split by `splitField` if given. */
export function countByDay<T extends Record<string, unknown>>(rows: T[], field: keyof T, n: number, splitField?: keyof T) {
  const days = lastNDays(n);
  const base = days.map((d) => ({ day: dayLabel(d), _iso: d } as Record<string, string | number>));
  for (const r of rows) {
    const iso = String(r[field] ?? "").slice(0, 10);
    const row = base.find((b) => b._iso === iso);
    if (!row) continue;
    const key = splitField ? String(r[splitField] ?? "other") : "count";
    row[key] = (Number(row[key]) || 0) + 1;
  }
  return base;
}

export function countBy<T extends Record<string, unknown>>(rows: T[], field: keyof T, label: (v: string) => string = (v) => v) {
  const map = new Map<string, number>();
  for (const r of rows) {
    const k = String(r[field] ?? "unknown");
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()].map(([k, value]) => ({ name: label(k), value })).sort((a, b) => b.value - a.value);
}

export function countByMonth<T extends Record<string, unknown>>(rows: T[], field: keyof T, n = 6) {
  const months = lastNMonths(n);
  return months.map((m) => ({ month: monthLabel(m), count: rows.filter((r) => String(r[field] ?? "").startsWith(m)).length }));
}
