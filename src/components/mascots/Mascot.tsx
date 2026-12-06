import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * The LittleSteps friends: soft, toy-like characters drawn as lightweight SVG
 * (no image downloads). Shading uses radial gradients for a gentle 3D look.
 * Decorative by default; pass `label` when the character carries meaning.
 */
export type MascotKind = "bear" | "bunny" | "frog" | "elephant" | "cloud";
export type MascotMood = "happy" | "wave" | "celebrate" | "calm" | "think";

const PALETTE: Record<MascotKind, { light: string; base: string; dark: string; belly: string; accent: string }> = {
  bear: { light: "#F8DDB8", base: "#EBB47E", dark: "#C98D58", belly: "#FCEBD3", accent: "#F9DDBD" },
  bunny: { light: "#FFF3F8", base: "#F7CFDF", dark: "#E2A5BF", belly: "#FFF8FB", accent: "#F4A9C4" },
  frog: { light: "#DDF7E6", base: "#A6E0BA", dark: "#77C496", belly: "#EEFBF2", accent: "#C9EFD6" },
  elephant: { light: "#E9F1FF", base: "#BED0F7", dark: "#93ABE3", belly: "#DFE9FD", accent: "#F7CFDF" },
  cloud: { light: "#FFFFFF", base: "#F4F0FF", dark: "#D4C9F5", belly: "#FFFFFF", accent: "#F7CFDF" },
};

export const MASCOT_NAMES: Record<MascotKind, string> = { bear: "Bobo the bear", bunny: "Lumi the bunny", frog: "Pip the frog", elephant: "Ellie the elephant", cloud: "Nimbus the cloud" };

const INK = "#3A2F4D";

function Eyes({ mood, y = 94, xl = 82, xr = 118 }: { mood: MascotMood; y?: number; xl?: number; xr?: number }) {
  if (mood === "calm") {
    return (
      <g stroke={INK} strokeWidth="3.2" strokeLinecap="round" fill="none">
        <path d={`M${xl - 7} ${y} q7 6 14 0`} /><path d={`M${xr - 7} ${y} q7 6 14 0`} />
      </g>
    );
  }
  const look = mood === "think" ? -2.5 : 0;
  return (
    <g className="ls-blink">
      {[xl, xr].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx="6.6" ry="8.2" fill={INK} />
          <circle cx={x + 2.2} cy={y - 3.2 + look} r="2.5" fill="#fff" />
          <circle cx={x - 2.2} cy={y + 3} r="1.1" fill="#fff" opacity=".8" />
        </g>
      ))}
    </g>
  );
}

function Mouth({ mood, x = 100, y = 108 }: { mood: MascotMood; x?: number; y?: number }) {
  if (mood === "celebrate") {
    return (
      <g>
        <path d={`M${x - 9} ${y - 1} q9 13 18 0 z`} fill="#7A3B52" />
        <path d={`M${x - 4.5} ${y + 5} q4.5 -4 9 0 q-4.5 3 -9 0`} fill="#F48FAF" />
      </g>
    );
  }
  if (mood === "think") return <path d={`M${x - 5} ${y + 1} q5 4 10 -1`} stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />;
  return <path d={`M${x - 7} ${y} q7 7 14 0`} stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />;
}

function Sparkles() {
  const star = (x: number, y: number, s: number, c: string, delay: string) => (
    <path key={`${x}${y}`} className="ls-twinkle" style={{ animationDelay: delay }} fill={c}
      d={`M${x} ${y - s} Q${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y} Q${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s} Q${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y} Q${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s}Z`} />
  );
  return <g>{star(26, 46, 9, "#FFD36E", "0s")}{star(176, 38, 7, "#A99AEF", ".6s")}{star(182, 104, 6, "#F59BB7", "1.1s")}{star(18, 112, 5, "#A99AEF", "1.5s")}</g>;
}

export function Mascot({ kind = "bear", mood = "happy", size = 120, className, label, still }: {
  kind?: MascotKind; mood?: MascotMood; size?: number; className?: string; label?: string; still?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const p = PALETTE[kind];
  const g = (n: string) => `url(#${uid}${n})`;
  const fill = g("b");

  const arms = kind === "cloud" ? null : mood === "celebrate" ? (
    <>
      <ellipse cx="52" cy="118" rx="11" ry="18" transform="rotate(32 52 118)" fill={fill} />
      <ellipse cx="148" cy="118" rx="11" ry="18" transform="rotate(-32 148 118)" fill={fill} />
    </>
  ) : mood === "wave" ? (
    <>
      <ellipse cx="58" cy="150" rx="11" ry="16" transform="rotate(18 58 150)" fill={fill} />
      <g className="ls-wave" style={{ transformOrigin: "140px 140px" }}>
        <ellipse cx="152" cy="116" rx="11" ry="18" transform="rotate(-30 152 116)" fill={fill} />
      </g>
    </>
  ) : (
    <>
      <ellipse cx="58" cy="150" rx="11" ry="16" transform="rotate(18 58 150)" fill={fill} />
      <ellipse cx="142" cy="150" rx="11" ry="16" transform="rotate(-18 142 150)" fill={fill} />
    </>
  );

  return (
    <svg viewBox="0 0 200 200" width={size} height={size} className={cn(!still && "ls-float", "overflow-visible", className)}
      role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      <defs>
        <radialGradient id={`${uid}b`} cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor={p.light} /><stop offset="0.55" stopColor={p.base} /><stop offset="1" stopColor={p.dark} />
        </radialGradient>
        <radialGradient id={`${uid}c`} cx="80" cy="60" r="150" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={p.light} /><stop offset="0.6" stopColor={p.base} /><stop offset="1" stopColor={p.dark} />
        </radialGradient>
        <radialGradient id={`${uid}l`} cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#fff" /><stop offset="1" stopColor={p.belly} />
        </radialGradient>
      </defs>

      <ellipse cx="100" cy="188" rx={kind === "cloud" ? 56 : 50} ry="7" fill="#5E4BB5" opacity=".12" />
      {mood === "celebrate" && <Sparkles />}

      {kind === "cloud" ? (
        <g>
          <g fill={g("c")}>
            <circle cx="66" cy="118" r="36" /><circle cx="102" cy="90" r="44" /><circle cx="138" cy="114" r="36" />
            <rect x="40" y="110" width="124" height="58" rx="29" />
          </g>
          <ellipse cx="86" cy="66" rx="18" ry="10" fill="#fff" opacity=".8" transform="rotate(-20 86 66)" />
          <Eyes mood={mood} y={118} xl={84} xr={120} />
          <ellipse cx="70" cy="134" rx="9" ry="5" fill="#F59BB7" opacity=".45" /><ellipse cx="134" cy="134" rx="9" ry="5" fill="#F59BB7" opacity=".45" />
          <Mouth mood={mood} x={102} y={134} />
        </g>
      ) : (
        <g>
          {/* ears and parts behind the head */}
          {kind === "bear" && (
            <g><circle cx="60" cy="52" r="19" fill={fill} /><circle cx="140" cy="52" r="19" fill={fill} />
              <circle cx="61" cy="54" r="10" fill={p.accent} /><circle cx="139" cy="54" r="10" fill={p.accent} /></g>
          )}
          {kind === "bunny" && (
            <g>
              <ellipse cx="78" cy="34" rx="14" ry="36" transform="rotate(-12 78 34)" fill={fill} />
              <ellipse cx="122" cy="34" rx="14" ry="36" transform="rotate(12 122 34)" fill={fill} />
              <ellipse cx="79" cy="38" rx="6.5" ry="25" transform="rotate(-12 79 38)" fill={p.accent} opacity=".8" />
              <ellipse cx="121" cy="38" rx="6.5" ry="25" transform="rotate(12 121 38)" fill={p.accent} opacity=".8" />
            </g>
          )}
          {kind === "elephant" && (
            <g><ellipse cx="46" cy="92" rx="30" ry="36" fill={fill} /><ellipse cx="154" cy="92" rx="30" ry="36" fill={fill} />
              <ellipse cx="49" cy="94" rx="17" ry="23" fill={p.accent} opacity=".85" /><ellipse cx="151" cy="94" rx="17" ry="23" fill={p.accent} opacity=".85" /></g>
          )}
          {kind === "frog" && <g><circle cx="72" cy="58" r="22" fill={fill} /><circle cx="128" cy="58" r="22" fill={fill} /></g>}

          {/* body */}
          <ellipse cx="80" cy="180" rx="15" ry="8.5" fill={fill} /><ellipse cx="120" cy="180" rx="15" ry="8.5" fill={fill} />
          <ellipse cx="100" cy="150" rx="45" ry="35" fill={fill} />
          <ellipse cx="100" cy="157" rx="26" ry="20" fill={g("l")} />
          {arms}

          {/* head */}
          {kind === "frog" ? <ellipse cx="100" cy="96" rx="60" ry="46" fill={fill} /> : <circle cx="100" cy="92" r="52" fill={fill} />}
          <ellipse cx="80" cy="62" rx="20" ry="11" fill="#fff" opacity=".55" transform="rotate(-24 80 62)" />

          {kind === "frog" ? (
            <g>
              <circle cx="72" cy="58" r="13" fill="#fff" /><circle cx="128" cy="58" r="13" fill="#fff" />
              <Eyes mood={mood} y={59} xl={72} xr={128} />
              <ellipse cx="62" cy="104" rx="9" ry="5" fill="#F59BB7" opacity=".45" /><ellipse cx="138" cy="104" rx="9" ry="5" fill="#F59BB7" opacity=".45" />
              {mood === "celebrate" ? <Mouth mood={mood} y={104} /> : <path d="M78 102 q22 18 44 0" stroke={INK} strokeWidth="3.2" strokeLinecap="round" fill="none" />}
            </g>
          ) : (
            <g>
              <Eyes mood={mood} y={kind === "elephant" ? 88 : 92} />
              <ellipse cx="68" cy="110" rx="9" ry="5.5" fill="#F59BB7" opacity=".45" /><ellipse cx="132" cy="110" rx="9" ry="5.5" fill="#F59BB7" opacity=".45" />
              {kind === "bear" && (
                <g><ellipse cx="100" cy="110" rx="19" ry="14" fill={p.accent} />
                  <ellipse cx="100" cy="103" rx="6.5" ry="4.8" fill="#5A3E36" /><ellipse cx="98" cy="101.5" rx="2" ry="1.2" fill="#fff" opacity=".7" />
                  <Mouth mood={mood} y={110} /></g>
              )}
              {kind === "bunny" && (
                <g><ellipse cx="100" cy="104" rx="4.5" ry="3.2" fill="#E68AA9" /><Mouth mood={mood} y={110} /></g>
              )}
              {kind === "elephant" && (
                <g>
                  <path d="M100 100 C 97 122, 104 134, 118 134" stroke={p.dark} strokeWidth="17" strokeLinecap="round" fill="none" />
                  <path d="M100 100 C 97 122, 104 134, 118 134" stroke={p.base} strokeWidth="12" strokeLinecap="round" fill="none" />
                  <path d="M86 114 q4 4 8 1" stroke={INK} strokeWidth="2.6" strokeLinecap="round" fill="none" />
                </g>
              )}
            </g>
          )}
        </g>
      )}
    </svg>
  );
}

/** Small floating decorations (clouds, sparkles, hearts) for heroes and empty states. */
export function Floaties({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 160" className={cn("pointer-events-none absolute", className)} aria-hidden focusable="false">
      <g className="ls-drift" fill="#fff" opacity=".75">
        <circle cx="40" cy="40" r="14" /><circle cx="58" cy="34" r="18" /><circle cx="78" cy="42" r="12" /><rect x="30" y="40" width="58" height="14" rx="7" />
      </g>
      <g className="ls-drift" style={{ animationDelay: "1.5s" }} fill="#fff" opacity=".55">
        <circle cx="232" cy="118" r="10" /><circle cx="246" cy="112" r="13" /><circle cx="262" cy="119" r="9" /><rect x="224" y="118" width="46" height="10" rx="5" />
      </g>
      <path className="ls-twinkle" d="M150 18 q2 8 10 10 q-8 2 -10 10 q-2 -8 -10 -10 q8 -2 10 -10z" fill="#FFD36E" />
      <path className="ls-twinkle" style={{ animationDelay: ".8s" }} d="M268 40 q1.5 6 7 7 q-5.5 1.5 -7 7 q-1.5 -5.5 -7 -7 q5.5 -1 7 -7z" fill="#fff" />
      <path className="ls-twinkle" style={{ animationDelay: "1.3s" }} d="M110 138 c-4-6 4-10 7-5 c3-5 11-1 7 5 l-7 7z" fill="#F59BB7" />
    </svg>
  );
}
