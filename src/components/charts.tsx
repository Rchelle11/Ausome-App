"use client";

import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const CHART_COLORS = ["#9B83C9", "#E89AB5", "#7FB08A", "#6FA3CF", "#E8B86D", "#B39DDB", "#F2A07B", "#8FC9C1"];

type Row = Record<string, string | number>;

export function SimpleBar({ data, xKey, bars, height = 240, stacked }: { data: Row[]; xKey: string; bars: { key: string; label: string; color?: string }[]; height?: number; stacked?: boolean }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">Not enough data yet.</p>;
  return (
    <div style={{ height }} role="img" aria-label={`Bar chart of ${bars.map((b) => b.label).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#ece8f0" />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "#898494" }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#898494" }} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "#EEE8F7" }} contentStyle={{ borderRadius: 12, border: "none", boxShadow: "0 4px 20px rgba(0,0,0,.1)" }} />
          {bars.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
          {bars.map((b, i) => <Bar key={b.key} dataKey={b.key} name={b.label} stackId={stacked ? "a" : undefined} fill={b.color ?? CHART_COLORS[i % CHART_COLORS.length]} radius={stacked ? 0 : [6, 6, 0, 0]} maxBarSize={36} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SimpleLine({ data, xKey, lines, height = 240, yMax }: { data: Row[]; xKey: string; lines: { key: string; label: string; color?: string }[]; height?: number; yMax?: number }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">Not enough data yet.</p>;
  return (
    <div style={{ height }} role="img" aria-label={`Line chart of ${lines.map((b) => b.label).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#ece8f0" />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "#898494" }} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} domain={yMax ? [0, yMax] : undefined} tick={{ fontSize: 11, fill: "#898494" }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={{ borderRadius: 12, border: "none", boxShadow: "0 4px 20px rgba(0,0,0,.1)" }} />
          {lines.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
          {lines.map((l, i) => <Line key={l.key} dataKey={l.key} name={l.label} stroke={l.color ?? CHART_COLORS[i % CHART_COLORS.length]} strokeWidth={2.5} dot={{ r: 3 }} type="monotone" connectNulls />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SimplePie({ data, height = 220 }: { data: { name: string; value: number }[]; height?: number }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">Not enough data yet.</p>;
  return (
    <div style={{ height }} role="img" aria-label="Pie chart">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2}>
            {data.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
          </Pie>
          <Tooltip contentStyle={{ borderRadius: 12, border: "none" }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
