/**
 * Early warning for the writer. Mirrors public.community_screen_text() in the
 * database, which is the real gate: flagged text is held for a moderator.
 */
export type ScreenReason = "dangerous_treatment" | "medication_dose" | "possible_diagnosis" | "personal_info" | "too_many_links";

const RULES: [ScreenReason, RegExp][] = [
  ["dangerous_treatment", /(miracle mineral|chlorine dioxide|\bmms\b|\bcd protocol|chelation|turpentine|kerosene|bleach (enema|bath|protocol)|parasite cleanse|cure[sd]? (his |her |their |my |your )?autism|gamot sa autism|lunas sa autism)/],
  ["medication_dose", /\b\d+(\.\d+)?\s?(mg|mcg|ml|iu|drops|patak)\b/],
  ["possible_diagnosis", /((your|ur|her|his|their|yung|ang) (child|son|daughter|kid|baby|anak)[^.!?]{0,40}\b(has|have|is|ay|may) (definitely |probably |clearly |surely )?(autism|autistic|adhd|asd|apraxia|sensory processing disorder|spd)\b)|(sounds like|looks like|parang|mukhang) (autism|adhd|asd|apraxia)\b|(definitely|clearly|obviously|siguradong) (autistic|has autism|may autism|adhd)/],
  ["personal_info", /(\+?63|\b0)9\d{2}[\s.-]?\d{3}[\s.-]?\d{4}|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/],
];

export function screenText(text: string): ScreenReason | null {
  const t = text.toLowerCase();
  for (const [reason, re] of RULES) if (re.test(t)) return reason;
  if ((t.match(/(https?:\/\/|www\.)/g) ?? []).length > 2) return "too_many_links";
  return null;
}

/** Display names may not carry professional titles; badges come only from admin verification. */
export const TITLE_IN_NAME = /\b(dr|doc|doctor|doktor|md|slp|ot|therapist|terapist|pediatrician|psychologist|psychiatrist|nurse|rn|licensed|prc|sped teacher|teacher)\b/i;
