import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { buildChildContext, retrieveSources } from "@/lib/ai/context";
import { detectEmergency, EMERGENCY_NOTICE, SYSTEM_PROMPT, trimHistory } from "@/lib/ai/safety";

export const runtime = "nodejs";
export const maxDuration = 120;

const bodySchema = z.object({
  childId: z.string().uuid(),
  conversationId: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(1).max(4000),
  /** One id per send; the same id is never charged twice. */
  requestId: z.string().uuid(),
});

type StoredMessage = { role: "user" | "assistant"; content: string; at: string; sources?: { n: number; title: string; slug: string; type: string; review_status: string; url: string | null }[]; emergency?: boolean; label?: string };

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { data: me } = await supabase.from("users").select("app_role").eq("id", user.id).maybeSingle();
  if (me?.app_role === "professional") return NextResponse.json({ error: "The AI Assistant is part of the parent portal." }, { status: 403 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { childId, conversationId, message, requestId } = parsed.data;

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "The AI assistant is not configured on this server yet (ANTHROPIC_API_KEY is missing). No AI response was generated." }, { status: 503 });
  }

  // Authorisation: RLS only returns the child / conversation if this user may use the assistant for them.
  let history: StoredMessage[] = [];
  if (conversationId) {
    const { data: conv } = await supabase.from("ai_conversations").select("messages,child_id").eq("id", conversationId).maybeSingle();
    if (!conv || conv.child_id !== childId) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    history = conv.messages as StoredMessage[];
  }
  const context = await buildChildContext(supabase, childId);
  if (!context) return NextResponse.json({ error: "Child not found or access not permitted." }, { status: 404 });

  // Reserve one AI Support Credit before calling the model. It is charged only if a reply is
  // saved, and refunded on any failure, so system errors never cost the parent a credit.
  const { error: reserveError } = await supabase.rpc("reserve_ai_credit", { p_request: requestId, p_credits: 1 });
  if (reserveError) {
    if (reserveError.message.includes("AI_LIMIT_REACHED")) return NextResponse.json({ error: "You've used all of this month's AI Support Credits. They refresh on the 1st of next month, or upgrade to LittleSteps Plus for 300 credits a month.", code: "AI_LIMIT_REACHED" }, { status: 429 });
    if (reserveError.message.includes("DUPLICATE_REQUEST")) return NextResponse.json({ error: "This message was already sent." }, { status: 409 });
    return NextResponse.json({ error: "Could not check your AI Support Credits." }, { status: 500 });
  }
  const refund = async () => { await supabase.rpc("settle_ai_credit", { p_request: requestId, p_success: false }); };

  const emergency = detectEmergency(message);
  const sources = await retrieveSources(supabase, message);
  const kb = sources.length
    ? sources.map((s, i) => `[S${i + 1}] "${s.title}" (${s.type === "calm_guide" ? "CalmSteps guide" : "article"}; ${s.review_status === "approved" ? "professionally reviewed" : "not yet professionally reviewed"}${s.publisher ? `; based on ${s.publisher}` : ""})\n${s.excerpt}`).join("\n\n")
    : "No matching knowledge-base entries. If you give general information, say it is general information.";

  const client = new Anthropic();
  const apiMessages = trimHistory([...history.map((m) => ({ role: m.role, content: m.content })), { role: "user" as const, content: message }]);
  // Turn-specific data goes in a second system block after the cached, stable safety prompt.
  const turnContext = `Authorised child context (mostly parent-reported observations; not clinical findings):\n${context}\n\nKnowledge base sources for this question:\n${kb}${emergency ? "\n\nThe parent's message may describe a medical emergency. Begin by telling them to call 911 / local emergency services immediately." : ""}`;

  let reply: string;
  try {
    const response = await client.beta.messages.create({
      model: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
      max_tokens: 4096,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }, { type: "text", text: turnContext }],
      messages: apiMessages as Anthropic.Beta.BetaMessageParam[],
    });
    if (response.stop_reason === "refusal") {
      reply = "I'm not able to help with that request. For questions about your child's health or development, please talk with your pediatrician or therapist.";
    } else {
      reply = response.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
      if (!reply) reply = "I couldn't produce an answer this time. Please try rephrasing your question.";
    }
  } catch (e) {
    await refund();
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "The AI service is busy. Please try again in a minute." }, { status: 429 });
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: "The AI service key is invalid. Please contact the app administrator." }, { status: 503 });
    if (e instanceof Anthropic.APIError) return NextResponse.json({ error: `The AI service returned an error (${e.status ?? "unknown"}).` }, { status: 502 });
    return NextResponse.json({ error: "Could not reach the AI service." }, { status: 502 });
  }

  if (emergency) reply = `${EMERGENCY_NOTICE}\n\n${reply}`;
  const now = new Date().toISOString();
  const cited = sources.map((s, i) => ({ n: i + 1, title: s.title, slug: s.slug, type: s.type, review_status: s.review_status, url: s.url }));
  const updated: StoredMessage[] = [...history, { role: "user", content: message, at: now }, { role: "assistant", content: reply, at: now, sources: cited, emergency, label: "AI-generated response" }];

  let id = conversationId ?? null;
  if (id) {
    const { error } = await supabase.from("ai_conversations").update({ messages: updated }).eq("id", id);
    if (error) { await refund(); return NextResponse.json({ error: "Could not save the conversation. No credit was used." }, { status: 500 }); }
  } else {
    const { data, error } = await supabase.from("ai_conversations").insert({ child_id: childId, user_id: user.id, title: message.slice(0, 60), messages: updated }).select("id").single();
    if (error) { await refund(); return NextResponse.json({ error: "You don't have permission to use the assistant for this child." }, { status: 403 }); }
    id = data.id;
  }
  const { data: remaining } = await supabase.rpc("settle_ai_credit", { p_request: requestId, p_success: true });
  return NextResponse.json({ conversationId: id, reply, sources: cited, emergency, remaining });
}
