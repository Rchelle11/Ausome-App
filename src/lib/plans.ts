export type Tier = "free" | "plus";
export type Cycle = "monthly" | "yearly";

/** Prices in centavos. The database (plan_prices) is the source of truth for checkout. */
export const PRICES: Record<Cycle, number> = { monthly: 19900, yearly: 199900 };
export const CHILD_LIMIT: Record<Tier, number> = { free: 3, plus: 10 };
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
  { en: "Up to 3 child profiles", fil: "Hanggang 3 profile ng anak" },
  { en: "All daily trackers, journal, milestones and reports", fil: "Lahat ng tracker, journal, milestone at ulat" },
  { en: "Help in hard moments (CalmSteps) and emergency guidance", fil: "Tulong sa mahihirap na sandali (CalmSteps) at gabay sa emergency" },
  { en: "Find a Specialist, bookings and messages", fil: "Maghanap ng Espesyalista, booking at mensahe" },
  { en: "Read Parent Circle", fil: "Magbasa sa Parent Circle" },
  { en: "20 AI questions a month", fil: "20 tanong sa AI bawat buwan" },
];
export const PLUS_FEATURES: L[] = [
  { en: "Up to 10 child profiles", fil: "Hanggang 10 profile ng anak" },
  { en: "Post, comment, react and join groups in Parent Circle", fil: "Mag-post, mag-comment, mag-react at sumali sa grupo sa Parent Circle" },
  { en: "Premium activity ideas", fil: "Premium na mga aktibidad" },
  { en: "300 AI questions a month", fil: "300 tanong sa AI bawat buwan" },
  { en: "Everything in Free", fil: "Lahat ng nasa Free" },
];
export const ALWAYS_FREE: L = {
  en: "Your children's records, emergency guidance and professional credentials are never locked behind a paywall.",
  fil: "Hindi kailanman nakakandado sa bayad ang records ng mga anak mo, gabay sa emergency at mga kredensyal ng propesyonal.",
};
