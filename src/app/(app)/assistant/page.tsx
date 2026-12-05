import { getSession, requireChild } from "@/lib/session";
import { PageHeader } from "@/components/ui/server";
import { Chat, type Conversation } from "./Chat";

export const metadata = { title: "AI Child Assistant" };

const LIMITS: Record<string, number> = { free: 20, premium: 300, family: 600 };

export default async function AssistantPage() {
  const { supabase, appUser } = await getSession();
  const { child } = await requireChild();
  const { data } = await supabase.from("ai_conversations").select("id,title,messages,updated_at").eq("child_id", child.id).order("updated_at", { ascending: false }).limit(30);
  const { data: usage } = await supabase.from("users").select("ai_messages_used,ai_usage_period").eq("id", appUser.id).single();
  const period = new Date().toISOString().slice(0, 7);
  const used = usage && String(usage.ai_usage_period ?? "").slice(0, 7) === period ? usage.ai_messages_used : 0;
  const limit = LIMITS[appUser.subscription_tier] ?? 20;
  return (
    <div>
      <PageHeader title="AI Child Assistant" emoji="🤖" subtitle={`Ask questions about ${child.name}'s routines, activities and observations. Answers use the information you've recorded and LittleSteps' learning library.`} />
      <Chat childId={child.id} childName={child.name} conversations={(data ?? []) as Conversation[]} remaining={Math.max(0, limit - used)} limit={limit} configured={Boolean(process.env.ANTHROPIC_API_KEY)} />
    </div>
  );
}
