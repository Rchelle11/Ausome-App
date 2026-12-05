"use client";
import { useState, type ReactNode } from "react";
import { Tabs } from "@/components/ui";

export function TabPanels({ tabs, initial }: { tabs: { value: string; label: string; content: ReactNode }[]; initial?: string }) {
  const [value, setValue] = useState(initial && tabs.some((t) => t.value === initial) ? initial : tabs[0]?.value);
  return (
    <div>
      <Tabs tabs={tabs.map(({ value, label }) => ({ value, label }))} value={value} onChange={setValue} />
      {tabs.map((t) => <div key={t.value} hidden={t.value !== value} role="tabpanel">{t.content}</div>)}
    </div>
  );
}
