import { getSession, requireChild } from "@/lib/session";
import { PageHeader } from "@/components/ui/server";
import { formatDateTime } from "@/lib/utils";
import { Chat, type Conversation } from "./Chat";

export const metadata = { title: "AI Child Assistant" };

type Credits = { allowance: number; used: number; remaining: number; period_start: string; resets_on: string; plus: boolean };
const STATUS: Record<string, string> = { charged: "1 credit used", refunded: "Refunded (no answer was given)", reserved: "In progress" };

export default async function AssistantPage() {
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const [{ data }, { data: creditData }] = await Promise.all([
    supabase.from("ai_conversations").select("id,title,messages,updated_at").eq("child_id", child.id).order("updated_at", { ascending: false }).limit(30),
    supabase.rpc("my_ai_credits"),
  ]);
  const credits = (creditData ?? { allowance: 20, used: 0, remaining: 20, period_start: "", resets_on: "", plus: false }) as Credits;
  const { data: history } = credits.period_start
    ? await supabase.from("ai_credit_events").select("id,status,credits,created_at").gte("period_start", credits.period_start).order("created_at", { ascending: false }).limit(50)
    : { data: [] };
  const resetsOn = credits.resets_on ? new Date(`${credits.resets_on}T00:00:00+08:00`).toLocaleDateString("en-PH", { month: "long", day: "numeric", timeZone: "Asia/Manila" }) : "the 1st of next month";
  return (
    <div>
      <PageHeader title="AI Assistant" emoji="💬" mascot={false} subtitle={`Ask questions about ${child.name}'s routines, activities and observations. Answers use the information you've recorded and LittleSteps' learning library.`} />
      <Chat childId={child.id} childName={child.name} conversations={(data ?? []) as Conversation[]} remaining={credits.remaining} limit={credits.allowance} resetsOn={resetsOn} plus={credits.plus} configured={Boolean(process.env.ANTHROPIC_API_KEY)} />
      <details className="card mt-4 p-4">
        <summary className="cursor-pointer text-sm font-semibold">AI Support Credits this month · {credits.used} used of {credits.allowance}</summary>
        <p className="mt-2 text-xs text-muted">Each question uses 1 credit. If the assistant can&apos;t answer because of a system problem, the credit is refunded. Credits refresh on {resetsOn} and don&apos;t roll over.</p>
        {(history ?? []).length === 0 ? <p className="mt-3 text-sm text-muted">No questions asked yet this month.</p> : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {(history ?? []).map((h) => (
              <li key={h.id} className="flex justify-between gap-3 py-2"><span>{formatDateTime(h.created_at)}</span><span className="text-muted">{STATUS[h.status] ?? h.status}</span></li>
            ))}
          </ul>
        )}
      </details>
    </div>
  );
}
