"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bot, BookOpen, MessageSquarePlus, Send, Trash2, User } from "lucide-react";
import { Alert, Badge, ConfirmButton, useToast } from "@/components/ui";
import { deleteConversation } from "@/lib/actions/assistant";
import { cn, formatDateTime } from "@/lib/utils";
import { Mascot } from "@/components/mascots/Mascot";

type Source = { n: number; title: string; slug: string; type: string; review_status: string; url: string | null };
type Msg = { role: "user" | "assistant"; content: string; at: string; sources?: Source[]; emergency?: boolean; label?: string };
export type Conversation = { id: string; title: string | null; messages: Msg[]; updated_at: string };

const CHIPS: { label: string; emoji: string; prompt: (name: string) => string }[] = [
  { label: "Development Tips", emoji: "🌱", prompt: (n) => `What are some everyday ways I can support ${n}'s development this week?` },
  { label: "Activity Ideas", emoji: "🧸", prompt: (n) => `Suggest a few simple activities ${n} might enjoy today, based on what I've recorded.` },
  { label: "Speech Support", emoji: "🗣️", prompt: (n) => `How can I encourage ${n}'s communication during our daily routines?` },
  { label: "Sensory Activities", emoji: "✨", prompt: (n) => `What calming sensory activities could help ${n}?` },
  { label: "Understand Behaviors", emoji: "💜", prompt: (n) => `Help me understand the patterns in ${n}'s recent behavior observations.` },
];

/** Minimal, safe markdown: paragraphs, bullet lists, **bold**. No HTML injection. */
function Rich({ text }: { text: string }) {
  const inline = (s: string, k: number): ReactNode[] => s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={`${k}-${i}`}>{part.slice(2, -2)}</strong> : <span key={`${k}-${i}`}>{part}</span>);
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
          return <ul key={i} className="list-disc space-y-1 pl-5">{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ""), j)}</li>)}</ul>;
        }
        if (/^#{1,4}\s/.test(b)) return <p key={i} className="font-semibold">{inline(b.replace(/^#{1,4}\s/, ""), i)}</p>;
        return <p key={i} className="whitespace-pre-wrap">{inline(b, i)}</p>;
      })}
    </div>
  );
}

function sourceHref(s: Source) {
  return s.type === "calm_guide" ? `/calmsteps/guides/${s.slug}` : `/learn/${s.slug}`;
}

export function Chat({ childId, childName, conversations, remaining: initialRemaining, limit, configured, resetsOn, plus }: {
  childId: string; childName: string; conversations: Conversation[]; remaining: number; limit: number; configured: boolean; resetsOn: string; plus: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [activeId, setActiveId] = useState<string | null>(conversations[0]?.id ?? null);
  const [messages, setMessages] = useState<Msg[]>(conversations[0]?.messages ?? []);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(initialRemaining);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy]);

  const open = (c: Conversation | null) => { setActiveId(c?.id ?? null); setMessages(c?.messages ?? []); setError(null); };

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true); setError(null); setInput("");
    setMessages((m) => [...m, { role: "user", content: message, at: new Date().toISOString() }]);
    try {
      const res = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ childId, conversationId: activeId, message, requestId: crypto.randomUUID() }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "AI_LIMIT_REACHED") setRemaining(0);
        setMessages((m) => m.slice(0, -1));
        setInput(message);
        setError(data.error ?? "Something went wrong.");
        return;
      }
      setMessages((m) => [...m, { role: "assistant", content: data.reply, at: new Date().toISOString(), sources: data.sources, emergency: data.emergency, label: "AI-generated response" }]);
      if (typeof data.remaining === "number") setRemaining(data.remaining);
      if (!activeId) setActiveId(data.conversationId);
      router.refresh();
    } catch {
      setMessages((m) => m.slice(0, -1));
      setInput(message);
      setError("Network error. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <aside className="card h-fit p-3 lg:order-none order-last">
        <button className="btn-soft mb-3 w-full" onClick={() => open(null)}><MessageSquarePlus className="h-4 w-4" />New conversation</button>
        {conversations.length === 0 ? <p className="px-1 text-sm text-muted">No conversations yet.</p> : (
          <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
            {conversations.map((c) => (
              <li key={c.id} className={cn("group flex items-center gap-1 rounded-xl", activeId === c.id && "bg-lavender/15")}>
                <button className="min-w-0 flex-1 px-2 py-2 text-left" onClick={() => open(c)}>
                  <div className="truncate text-sm font-medium">{c.title || "Conversation"}</div>
                  <div className="text-xs text-muted">{formatDateTime(c.updated_at)}</div>
                </button>
                <ConfirmButton className="rounded-lg p-2 text-muted hover:text-red-600" message="Delete this conversation?" onConfirm={async () => {
                  const r = await deleteConversation(c.id);
                  if (!r.ok) return toast(r.error, "error");
                  if (activeId === c.id) open(null);
                  toast("Conversation deleted"); router.refresh();
                }}><Trash2 className="h-4 w-4" /><span className="sr-only">Delete</span></ConfirmButton>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 border-t border-line pt-3 text-xs text-muted">
          <p><span className="font-semibold text-ink">{remaining}</span> of {limit} AI Support Credits left · refresh {resetsOn}</p>
          <p className="mt-1">1 credit per question. Unused credits don&apos;t roll over.</p>
          {!plus && <Link href="/billing" className="mt-1 inline-block font-semibold text-lavender-dark underline">Get 300 a month with Plus</Link>}
        </div>
      </aside>

      <section className="flex min-h-[70vh] flex-col overflow-hidden rounded-[2rem] border border-white bg-gradient-to-b from-lavender-soft via-white to-pink/60 shadow-[var(--shadow-soft)]">
        <div className="flex items-center gap-3 px-4 pb-2 pt-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-[var(--shadow-soft)]"><Mascot kind="cloud" size={38} still /></span>
          <div className="min-w-0 flex-1">
            <p className="font-extrabold leading-tight">LittleSteps Companion</p>
            <p className="text-xs text-muted">A parent support assistant, not a doctor</p>
          </div>
          <span className={cn("shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold shadow-[var(--shadow-soft)]", remaining > 0 ? "bg-white text-lavender-dark" : "bg-pink text-[#8a3d63]")} title={`Refresh ${resetsOn}`}>
            ✨ {remaining}/{limit} <span className="font-semibold">credits</span>
          </span>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
          {!configured && <Alert tone="warn" title="AI assistant not configured">The server has no AI API key set, so the assistant can&apos;t answer yet. An administrator needs to set ANTHROPIC_API_KEY.</Alert>}
          {messages.length === 0 && (
            <div className="ls-rise flex flex-col items-center py-6 text-center">
              <div className="relative">
                <span aria-hidden className="absolute inset-0 -z-10 m-auto h-40 w-40 rounded-full bg-[#ffd9a8]/40 blur-2xl" />
                <Mascot kind="cloud" mood="wave" size={150} />
              </div>
              <h2 className="mt-2 text-2xl font-extrabold leading-tight sm:text-3xl">Hello! How can I help you today?</h2>
              <p className="mx-auto mt-1 max-w-md text-muted">Your little companion for {childName}&apos;s development.</p>
              <div className="mt-5 flex max-w-xl flex-wrap justify-center gap-2">
                {CHIPS.map((c) => (
                  <button key={c.label} type="button" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white bg-white px-4 text-sm font-bold text-ink shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:bg-lavender-soft active:scale-95 disabled:opacity-50"
                    onClick={() => send(c.prompt(childName))} disabled={busy || !configured || remaining <= 0}>
                    <span aria-hidden>{c.emoji}</span>{c.label}
                  </button>
                ))}
              </div>
              <p className="mx-auto mt-5 max-w-md text-xs text-muted">It reads the records you&apos;re allowed to see and suggests ideas. It never diagnoses and doesn&apos;t replace your pediatrician or therapists. In an emergency call <strong>911</strong>.</p>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={cn("ls-rise flex items-end gap-2", m.role === "user" && "flex-row-reverse")}>
              {m.role === "user"
                ? <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pink text-[#8a3d63]"><User className="h-4 w-4" aria-hidden /></span>
                : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-[var(--shadow-soft)]"><Mascot kind="cloud" size={30} still /></span>}
              <div className={cn("max-w-[85%] px-4 py-3 text-sm shadow-[var(--shadow-soft)]",
                m.role === "user" ? "rounded-3xl rounded-br-md bg-gradient-to-br from-[#7a66cf] to-[#6553be] text-white"
                  : m.emergency ? "rounded-3xl rounded-bl-md border border-red-200 bg-red-50" : "rounded-3xl rounded-bl-md bg-white")}>
                {m.emergency && <div className="mb-2 flex items-center gap-1 font-semibold text-red-700"><AlertTriangle className="h-4 w-4" />Possible emergency</div>}
                {m.role === "assistant" ? <Rich text={m.content} /> : <p className="whitespace-pre-wrap">{m.content}</p>}
                {m.role === "assistant" && (
                  <div className="mt-3 space-y-2 border-t border-black/5 pt-2">
                    <Badge tone="lavender"><Bot className="h-3 w-3" />{m.label ?? "AI-generated response"}</Badge>
                    {m.sources && m.sources.length > 0 && (
                      <div className="text-xs">
                        <div className="mb-1 font-medium text-muted">Sources from the LittleSteps library</div>
                        <ul className="space-y-1">
                          {m.sources.map((s) => (
                            <li key={s.n} className="flex flex-wrap items-center gap-1">
                              <span className="font-mono">[S{s.n}]</span>
                              <Link className="text-lavender-dark underline" href={sourceHref(s)}><BookOpen className="mr-0.5 inline h-3 w-3" />{s.title}</Link>
                              <Badge tone={s.review_status === "approved" ? "sage" : "amber"}>{s.review_status === "approved" ? "Professionally reviewed" : "Not yet professionally reviewed"}</Badge>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex items-end gap-2" role="status">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-[var(--shadow-soft)]"><Mascot kind="cloud" mood="think" size={30} /></span>
              <span className="flex gap-1 rounded-3xl rounded-bl-md bg-white px-4 py-3 shadow-[var(--shadow-soft)]">
                {[0, 1, 2].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-lavender-light" style={{ animationDelay: `${d * 0.15}s` }} />)}
                <span className="sr-only">Thinking…</span>
              </span>
            </div>
          )}
          <div ref={endRef} />
        </div>
        {error && <div className="px-4"><Alert tone="danger">{error}</Alert></div>}
        <form className="m-3 flex items-end gap-2 rounded-[1.75rem] border border-[#e2dbfb] bg-white p-2 pl-4 shadow-[var(--shadow-soft)] focus-within:ring-2 focus-within:ring-lavender/30" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <label htmlFor="ai-input" className="sr-only">Your question</label>
          <textarea id="ai-input" className="min-h-11 flex-1 resize-none bg-transparent py-2.5 text-sm outline-none placeholder:text-muted" rows={1} maxLength={4000} placeholder="Ask anything…" value={input}
            onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }} disabled={busy || !configured || remaining <= 0} />
          <button className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7a66cf] to-[#6553be] text-white shadow-md transition hover:-translate-y-0.5 active:scale-90 disabled:opacity-40" disabled={busy || !input.trim() || !configured || remaining <= 0} aria-label="Send">
            <Send className="h-4 w-4" aria-hidden />
          </button>
        </form>
        {remaining <= 0 && <p className="px-5 pb-3 text-xs text-muted">You&apos;ve used this month&apos;s AI Support Credits. They refresh on {resetsOn}.{!plus && <> <Link href="/billing" className="font-semibold underline">Upgrade to LittleSteps Plus</Link> for 300 credits a month.</>}</p>}
      </section>
    </div>
  );
}
