export type Tier = "free" | "plus";
export type Cycle = "monthly" | "yearly";

/** Prices in centavos. The database (plan_prices) is the source of truth for checkout. */
export const PRICES: Record<Cycle, number> = { monthly: 19900, yearly: 199900 };
export const CHILD_LIMIT: Record<Tier, number> = { free: 1, plus: 10 };
export const AI_LIMIT: Record<Tier, number> = { free: 20, plus: 300 };

export const isPlus = (tier: string | null | undefined) => tier === "plus";
export const tierOf = (tier: string | null | undefined): Tier => (tier === "plus" ? "plus" : "free");

export const peso = (centavos: number) =>
  `₱${(centavos / 100).toLocaleString("en-PH", { minimumFractionDigits: centavos % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** ₱1,999 / 12 = ₱166.58 a month; saves ₱389 against 12 × ₱199. */
export const YEARLY_MONTHLY_EQUIV = Math.floor(PRICES.yearly / 12);
export const YEARLY_SAVINGS = PRICES.monthly * 12 - PRICES.yearly;

type L = { en: string; fil: string };
export const FREE_FEATURES: L[] = [
  { en: "1 child profile", fil: "1 profile ng anak" },
  { en: "Developmental tracking and milestones", fil: "Pagsubaybay sa development at milestones" },
  { en: "Journal, speech, food and sensory trackers", fil: "Journal, speech, food at sensory tracker" },
  { en: "Basic CalmSteps and the awareness guide", fil: "Basic CalmSteps at gabay sa awareness" },
  { en: "Basic reports", fil: "Basic na ulat" },
  { en: "20 AI Support Credits a month", fil: "20 AI Support Credits bawat buwan" },
];
export const PLUS_FEATURES: L[] = [
  { en: "Everything in Free", fil: "Lahat ng nasa Free" },
  { en: "More child profiles (up to 10)", fil: "Mas maraming profile ng anak (hanggang 10)" },
  { en: "Find a Specialist: verified profiles, credentials and clinic info", fil: "Maghanap ng Espesyalista: verified na profile, kredensyal at clinic" },
  { en: "Book and manage appointments", fil: "Mag-book at mag-manage ng appointment" },
  { en: "Message professionals directly", fil: "Direktang mag-message sa propesyonal" },
  { en: "Parent Circle: posts, comments, reactions and private groups", fil: "Parent Circle: post, comment, reaction at pribadong grupo" },
  { en: "Premium activities", fil: "Premium na mga aktibidad" },
  { en: "Advanced reports and insights", fil: "Advanced na ulat at insight" },
  { en: "300 AI Support Credits a month", fil: "300 AI Support Credits bawat buwan" },
];
/** Side-by-side comparison: [feature, free, plus]. true/false render as a check / dash. */
export const COMPARISON: [L, boolean | L, boolean | L][] = [
  [{ en: "Child profiles", fil: "Profile ng anak" }, { en: "1", fil: "1" }, { en: "Up to 10", fil: "Hanggang 10" }],
  [{ en: "AI Support Credits", fil: "AI Support Credits" }, { en: "20 / month", fil: "20 / buwan" }, { en: "300 / month", fil: "300 / buwan" }],
  [{ en: "Developmental tracking and milestones", fil: "Development at milestones" }, true, true],
  [{ en: "Journal, speech, food and sensory trackers", fil: "Journal, speech, food at sensory tracker" }, true, true],
  [{ en: "CalmSteps and awareness guide", fil: "CalmSteps at gabay sa awareness" }, { en: "Basic", fil: "Basic" }, true],
  [{ en: "Reports", fil: "Mga ulat" }, { en: "Basic", fil: "Basic" }, { en: "Advanced + insights", fil: "Advanced + insight" }],
  [{ en: "Premium activities", fil: "Premium na aktibidad" }, false, true],
  [{ en: "Find a Specialist and verified profiles", fil: "Maghanap ng Espesyalista at verified na profile" }, false, true],
  [{ en: "Appointment booking", fil: "Pag-book ng appointment" }, false, true],
  [{ en: "Messages with professionals", fil: "Mensahe sa propesyonal" }, false, true],
  [{ en: "Parent Circle", fil: "Parent Circle" }, false, true],
];
export const ALWAYS_FREE: L = {
  en: "Your children's records and emergency guidance are never locked. If Plus ends, nothing is deleted.",
  fil: "Hindi kailanman nakakandado ang records ng mga anak mo at gabay sa emergency. Kapag natapos ang Plus, walang mabubura.",
};
