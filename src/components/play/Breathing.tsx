"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";

const IN_MS = 4000;
const OUT_MS = 6000;

/** Slow breathing circle: 4 seconds in, 6 seconds out. For a child and parent to do together. */
export function Breathing({ lang, rounds = 5, onDone }: { lang: Lang; rounds?: number; onDone?: () => void }) {
  const [phase, setPhase] = useState<"in" | "out">("in");
  const [count, setCount] = useState(0);
  const done = count >= rounds;
  const [started, setStarted] = useState(false);
  useEffect(() => { const r = requestAnimationFrame(() => setStarted(true)); return () => cancelAnimationFrame(r); }, []);

  useEffect(() => {
    if (done) return;
    const t = setTimeout(() => {
      if (phase === "in") setPhase("out");
      else { setPhase("in"); setCount((c) => c + 1); }
    }, phase === "in" ? IN_MS : OUT_MS);
    return () => clearTimeout(t);
  }, [phase, done]);

  const text = done
    ? (lang === "fil" ? "Tapos na. Magaling! 🌟" : "All done. Well done! 🌟")
    : phase === "in" ? (lang === "fil" ? "Huminga papasok…" : "Breathe in…") : (lang === "fil" ? "Huminga palabas…" : "Breathe out…");

  return (
    <div className="flex flex-col items-center gap-6 py-6">
      <div className="flex h-72 w-72 items-center justify-center">
        <div
          aria-hidden
          className="rounded-full bg-gradient-to-br from-[#8cc8f0] to-[#bba5e8] shadow-lg motion-safe:transition-transform motion-safe:ease-in-out"
          style={{
            width: 240, height: 240,
            transform: !started ? "scale(0.45)" : done ? "scale(0.8)" : phase === "in" ? "scale(1)" : "scale(0.45)",
            transitionDuration: `${phase === "in" ? IN_MS : OUT_MS}ms`,
            opacity: phase === "in" || done ? 1 : 0.75,
          }}
        />
      </div>
      <p className="text-2xl font-semibold" aria-live="polite">{text}</p>
      {!done && <p className="text-sm text-muted">{count + 1} / {rounds}</p>}
      {done && onDone && <button type="button" onClick={onDone} className="btn-primary">{lang === "fil" ? "Bumalik" : "Back"}</button>}
      {done && !onDone && <button type="button" onClick={() => { setCount(0); setPhase("in"); }} className="btn-soft">{lang === "fil" ? "Ulitin" : "Again"}</button>}
    </div>
  );
}
