"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, X } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Breathing } from "./Breathing";

type GameId = "bubbles" | "match" | "animals" | "breathe";
type L = { en: string; fil: string };

const GAMES: { id: GameId; emoji: string; title: L; desc: L; tone: string }[] = [
  { id: "bubbles", emoji: "🫧", title: { en: "Pop the bubbles", fil: "Putukin ang bula" }, desc: { en: "Tap the bubbles. Calm cause and effect.", fil: "Pindutin ang mga bula." }, tone: "bg-sky" },
  { id: "animals", emoji: "🐮", title: { en: "Animal friends", fil: "Mga hayop" }, desc: { en: "Tap an animal to hear its name and sound.", fil: "Pindutin ang hayop para marinig ang pangalan at tunog." }, tone: "bg-sage" },
  { id: "match", emoji: "🔍", title: { en: "Find the same", fil: "Hanapin ang kapareho" }, desc: { en: "Find the picture that matches.", fil: "Hanapin ang larawang kapareho." }, tone: "bg-pink" },
  { id: "breathe", emoji: "🌬️", title: { en: "Calm breathing", fil: "Kalmadong paghinga" }, desc: { en: "Breathe slowly with the circle — together.", fil: "Huminga nang dahan-dahan kasabay ng bilog." }, tone: "bg-lavender-soft" },
];

const PICTURES: { emoji: string; name: L }[] = [
  { emoji: "🍎", name: { en: "Apple", fil: "Mansanas" } }, { emoji: "⚽", name: { en: "Ball", fil: "Bola" } },
  { emoji: "🐱", name: { en: "Cat", fil: "Pusa" } }, { emoji: "🐶", name: { en: "Dog", fil: "Aso" } },
  { emoji: "🐟", name: { en: "Fish", fil: "Isda" } }, { emoji: "🚗", name: { en: "Car", fil: "Kotse" } },
  { emoji: "🍌", name: { en: "Banana", fil: "Saging" } }, { emoji: "⭐", name: { en: "Star", fil: "Bituin" } },
  { emoji: "🦆", name: { en: "Duck", fil: "Pato" } }, { emoji: "🌸", name: { en: "Flower", fil: "Bulaklak" } },
];

const ANIMALS: { emoji: string; name: L; sound: L; tone: string }[] = [
  { emoji: "🐶", name: { en: "Dog", fil: "Aso" }, sound: { en: "Woof woof", fil: "Aw aw" }, tone: "bg-cream" },
  { emoji: "🐱", name: { en: "Cat", fil: "Pusa" }, sound: { en: "Meow", fil: "Miyaw" }, tone: "bg-pink" },
  { emoji: "🐮", name: { en: "Cow", fil: "Baka" }, sound: { en: "Moo", fil: "Mmmoo" }, tone: "bg-sage" },
  { emoji: "🐓", name: { en: "Rooster", fil: "Manok" }, sound: { en: "Cock-a-doodle-doo", fil: "Tiktilaok" }, tone: "bg-amber-50" },
  { emoji: "🦆", name: { en: "Duck", fil: "Pato" }, sound: { en: "Quack quack", fil: "Kwak kwak" }, tone: "bg-sky" },
  { emoji: "🐸", name: { en: "Frog", fil: "Palaka" }, sound: { en: "Ribbit", fil: "Kokak" }, tone: "bg-lavender-soft" },
];

const BUBBLE_COLORS = ["#8cc8f0", "#bba5e8", "#f2a7c1", "#9fd3aa", "#f6d27a"];

function useSound(enabled: boolean, lang: Lang) {
  const ctx = useRef<AudioContext | null>(null);
  const tone = useCallback((freq = 520) => {
    if (!enabled || typeof window === "undefined") return;
    try {
      ctx.current ??= new AudioContext();
      const ac = ctx.current;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.06, ac.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.25);
      osc.connect(gain).connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + 0.3);
    } catch { /* audio not available */ }
  }, [enabled]);
  const say = useCallback((text: string) => {
    if (!enabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "fil" ? "fil-PH" : "en-US";
    u.rate = 0.85;
    u.volume = 0.8;
    window.speechSynthesis.speak(u);
  }, [enabled, lang]);
  return { tone, say };
}

function pickRandom<T>(arr: T[], n: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
  return copy.slice(0, n);
}

/* ---------------------------------------------------------------- Bubbles */
type Bubble = { id: number; x: number; y: number; size: number; color: string; popping: boolean };
function newBubble(id: number): Bubble {
  return { id, x: 4 + Math.random() * 78, y: 4 + Math.random() * 66, size: 70 + Math.random() * 50, color: BUBBLE_COLORS[id % BUBBLE_COLORS.length], popping: false };
}
function Bubbles({ tone }: { tone: (f?: number) => void }) {
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const next = useRef(0);
  useEffect(() => { setBubbles(Array.from({ length: 6 }, () => newBubble(next.current++))); }, []);
  const pop = (id: number) => {
    tone(440 + Math.random() * 300);
    setBubbles((bs) => bs.map((b) => (b.id === id ? { ...b, popping: true } : b)));
    setTimeout(() => setBubbles((bs) => [...bs.filter((b) => b.id !== id), newBubble(next.current++)]), 450);
  };
  return (
    <div className="relative h-[60vh] min-h-80 w-full overflow-hidden rounded-3xl bg-gradient-to-b from-sky/60 to-white">
      {bubbles.map((b) => (
        <button key={b.id} type="button" aria-label="Bubble" onClick={() => !b.popping && pop(b.id)}
          className={cn("absolute rounded-full border-2 border-white/80 shadow-[inset_-8px_-8px_20px_rgba(255,255,255,0.7)] motion-safe:transition-all motion-safe:duration-500 motion-safe:animate-[ls-drift_6s_ease-in-out_infinite]",
            b.popping && "scale-150 opacity-0")}
          style={{ left: `${b.x}%`, top: `${b.y}%`, width: b.size, height: b.size, background: `radial-gradient(circle at 30% 30%, #ffffffcc 0 18%, ${b.color} 45%)`, animationDelay: `${(b.id % 5) * 0.7}s` }} />
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- Match */
function Match({ lang, say, tone }: { lang: Lang; say: (t: string) => void; tone: (f?: number) => void }) {
  const [choices, setChoices] = useState(2);
  const [round, setRound] = useState<{ target: (typeof PICTURES)[number]; options: (typeof PICTURES)[number][] } | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [right, setRight] = useState(false);

  const newRound = useCallback((n: number) => {
    const options = pickRandom(PICTURES, n);
    setRound({ target: options[Math.floor(Math.random() * options.length)], options });
    setRight(false); setWrong(null);
  }, []);
  useEffect(() => { newRound(choices); }, [choices, newRound]);

  if (!round) return null;
  const choose = (p: (typeof PICTURES)[number]) => {
    if (right) return;
    if (p.emoji === round.target.emoji) {
      setRight(true); tone(660); say(`${lang === "fil" ? "Tama!" : "Yes!"} ${p.name[lang]}`);
      setTimeout(() => newRound(choices), 1600);
    } else {
      setWrong(p.emoji);
      setTimeout(() => setWrong(null), 600);
    }
  };
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex gap-2 text-sm" role="group" aria-label={lang === "fil" ? "Dami ng pagpipilian" : "Number of choices"}>
        {[2, 3, 4].map((n) => (
          <button key={n} type="button" onClick={() => setChoices(n)} aria-pressed={choices === n}
            className={cn("rounded-full px-4 py-1.5 font-medium", choices === n ? "bg-lavender text-white" : "bg-white")}>{n}</button>
        ))}
      </div>
      <div className="flex flex-col items-center rounded-3xl bg-white px-10 py-6 shadow-[var(--shadow-soft)]">
        <p className="mb-2 text-sm text-muted">{lang === "fil" ? "Hanapin ito:" : "Find this:"}</p>
        <span className="text-8xl" aria-label={round.target.name[lang]}>{round.target.emoji}</span>
        <p className={cn("mt-2 h-7 text-xl font-semibold text-lavender-dark", !right && "invisible")} aria-live="polite">
          {right ? `🎉 ${round.target.name[lang]}!` : "."}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-4">
        {round.options.map((p) => (
          <button key={p.emoji} type="button" onClick={() => choose(p)} aria-label={p.name[lang]}
            className={cn("flex h-32 w-32 items-center justify-center rounded-3xl bg-white text-7xl shadow-[var(--shadow-soft)] motion-safe:transition",
              right && p.emoji === round.target.emoji && "ring-4 ring-sage motion-safe:scale-110",
              wrong === p.emoji && "motion-safe:animate-[ls-wiggle_0.5s_ease-in-out]")}>
            {p.emoji}
          </button>
        ))}
      </div>
      <p className="h-5 text-sm text-muted" aria-live="polite">{wrong ? (lang === "fil" ? "Subukan ulit 💜" : "Try again 💜") : ""}</p>
    </div>
  );
}

/* ---------------------------------------------------------------- Animals */
function Animals({ lang, say }: { lang: Lang; say: (t: string) => void }) {
  const [active, setActive] = useState<number | null>(null);
  const [taps, setTaps] = useState(0);
  const tap = (i: number) => {
    setActive(i);
    setTaps((t) => t + 1);
    say(`${ANIMALS[i].name[lang]}. ${ANIMALS[i].sound[lang]}`);
  };
  return (
    <div className="flex flex-col items-center gap-6">
      <p className="h-9 text-2xl font-semibold text-lavender-dark" aria-live="polite">
        {active !== null ? `${ANIMALS[active].name[lang]} — “${ANIMALS[active].sound[lang]}”` : (lang === "fil" ? "Pindutin ang isang hayop" : "Tap an animal")}
      </p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {ANIMALS.map((a, i) => (
          <button key={`${a.emoji}-${active === i ? taps : 0}`} type="button" onClick={() => tap(i)} aria-label={a.name[lang]}
            className={cn("flex h-36 w-36 flex-col items-center justify-center rounded-3xl text-7xl shadow-[var(--shadow-soft)]", a.tone,
              active === i && "ring-4 ring-lavender motion-safe:animate-[ls-bounce_0.6s_ease-in-out]")}>
            <span>{a.emoji}</span>
            <span className="mt-1 text-sm font-semibold text-ink">{a.name[lang]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Shell */
export function Games({ lang }: { lang: Lang }) {
  const [game, setGame] = useState<GameId | null>(null);
  const [sound, setSound] = useState(false);
  const [finished, setFinished] = useState(false);
  const { tone, say } = useSound(sound, lang);

  useEffect(() => () => { if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); }, []);

  const allDone = () => { setGame(null); setFinished(true); setTimeout(() => setFinished(false), 2500); };
  const current = GAMES.find((g) => g.id === game);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <button type="button" onClick={() => setSound(!sound)} aria-pressed={sound} className="btn-soft">
          {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          {sound ? (lang === "fil" ? "May tunog" : "Sound on") : (lang === "fil" ? "Walang tunog" : "Sound off")}
        </button>
        {game && (
          <button type="button" onClick={allDone} className="btn-primary text-base">
            <X className="h-5 w-5" />{lang === "fil" ? "Tapos na" : "All done"}
          </button>
        )}
      </div>

      {finished && !game && (
        <div className="mb-4 rounded-3xl bg-sage p-6 text-center text-2xl font-semibold text-[#3f6b4a]" aria-live="polite">
          {lang === "fil" ? "Tapos na ang laro. Magaling! 🌟" : "All done. Great playing! 🌟"}
        </div>
      )}

      {!game && (
        <div className="grid gap-4 sm:grid-cols-2">
          {GAMES.map((g) => (
            <button key={g.id} type="button" onClick={() => setGame(g.id)}
              className={cn("flex items-center gap-4 rounded-3xl p-5 text-left shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5", g.tone)}>
              <span className="text-6xl" aria-hidden>{g.emoji}</span>
              <span><span className="block text-lg font-bold">{g.title[lang]}</span><span className="block text-sm text-muted">{g.desc[lang]}</span></span>
            </button>
          ))}
        </div>
      )}

      {game && current && (
        <section aria-label={current.title[lang]}>
          <h2 className="mb-4 text-center text-xl font-bold">{current.title[lang]}</h2>
          {game === "bubbles" && <Bubbles tone={tone} />}
          {game === "match" && <Match lang={lang} say={say} tone={tone} />}
          {game === "animals" && <Animals lang={lang} say={say} />}
          {game === "breathe" && <Breathing lang={lang} onDone={allDone} />}
        </section>
      )}
    </div>
  );
}
