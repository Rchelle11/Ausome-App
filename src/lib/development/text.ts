import type { Lang } from "@/lib/i18n";
import type { Answer, NextStep } from "./summary";

type L = Record<Lang, string>;
const l = (en: string, fil: string): L => ({ en, fil });

export const ANSWERS: { key: Answer; label: L }[] = [
  { key: "consistently", label: l("Yes, consistently", "Oo, palagi") },
  { key: "sometimes", label: l("Sometimes", "Minsan") },
  { key: "not_yet", label: l("Not yet", "Hindi pa") },
  { key: "not_sure", label: l("Not sure", "Hindi sigurado") },
  { key: "not_applicable", label: l("Not applicable", "Hindi angkop") },
];
export const answerLabel = (a: string | undefined, lang: Lang) => ANSWERS.find((x) => x.key === a)?.label[lang] ?? "";

export const DOMAINS: Record<string, L> = {
  communication: l("Communication", "Komunikasyon"), social: l("Social connection", "Pakikisalamuha"), gestures: l("Gestures & pointing", "Senyas at pagturo"),
  play: l("Play", "Paglalaro"), repetitive: l("Repetitive movements", "Paulit-ulit na galaw"), routines: l("Routines & interests", "Routine at hilig"),
  sensory: l("Sensory", "Sensory"), emotional: l("Emotions", "Emosyon"), regression: l("Loss of skills", "Pagkawala ng kasanayan"),
};

export const AGE_BANDS: Record<string, string> = {
  "0-6m": "age-0-6m", "6-12m": "age-6-12m", "12-18m": "age-12-18m", "18-24m": "age-18-24m",
  "2-3y": "age-2-3y", "3-4y": "age-3-4y", "4-5y": "age-4-5y", "5-6y": "age-5-6y",
};

export const NEXT_STEPS: Record<NextStep, { label: L; href?: string }> = {
  prompt_assessment: { label: l("Contact your pediatrician soon about the loss of skills. Loss of skills should be checked promptly.", "Kontakin agad ang pediatrician tungkol sa pagkawala ng kasanayan. Dapat itong masuri kaagad."), href: "/development/learn/when-to-talk" },
  talk_pediatrician: { label: l("Bring these observations to your pediatrician or a developmental specialist.", "Dalhin ang mga obserbasyong ito sa pediatrician o developmental specialist."), href: "/development/learn/when-to-talk" },
  share_summary: { label: l("Download or print this summary to share at the visit.", "I-download o i-print ang buod na ito para maibahagi sa konsultasyon.") },
  find_specialist: { label: l("Look for a professional who can do a developmental assessment.", "Maghanap ng propesyonal na puwedeng gumawa ng developmental assessment."), href: "/specialists/search?concern=developmental_delay" },
  keep_observing: { label: l("Keep noticing and noting examples in daily life. Update this summary any time.", "Patuloy na pansinin at itala ang mga halimbawa. Puwedeng i-update ang buod anumang oras.") },
  learn_more: { label: l("Read the guide pages on development and support.", "Basahin ang mga pahina ng gabay tungkol sa development at suporta."), href: "/development/lessons" },
};

export const SECTIONS = {
  lesson: { href: "/development/lessons", emoji: "📘", title: l("Learn about autism", "Alamin ang tungkol sa autism"), desc: l("Short lessons in plain language", "Maiikling aralin sa simpleng salita") },
  age_guide: { href: "/development/ages", emoji: "📅", title: l("Age-by-age guide", "Gabay ayon sa edad"), desc: l("What many children do at each age", "Ano ang ginagawa ng maraming bata sa bawat edad") },
  sign_card: { href: "/development/signs", emoji: "🔎", title: l("Early signs", "Mga maagang senyales"), desc: l("Differences some parents notice", "Mga pagkakaibang napapansin ng ilang magulang") },
  seek_help: { href: "/development/help", emoji: "🩺", title: l("When & how to get help", "Kailan at paano humingi ng tulong"), desc: l("Screening, assessment and who to see", "Screening, assessment at sino ang lalapitan") },
} as const;
export type Section = keyof typeof SECTIONS;

export const SAFE_STATEMENT = l(
  "Some of your observations may be worth discussing with a developmental specialist. This guide cannot determine whether your child has autism.",
  "Ang ilan sa iyong mga obserbasyon ay maaaring mainam na pag-usapan kasama ang isang developmental specialist. Hindi matutukoy ng gabay na ito kung may autism ang iyong anak.",
);
export const NOT_DIAGNOSIS = l(
  "This guide is for learning and noticing. It does not screen, score or diagnose. Only qualified professionals can diagnose autism.",
  "Para sa pag-aaral at pagpansin ang gabay na ito. Hindi ito nagsi-screen, nagbibigay ng score o nagdi-diagnose. Mga kwalipikadong propesyonal lang ang puwedeng mag-diagnose ng autism.",
);
export const REGRESSION_ALERT = l(
  "You noted that your child may have lost skills they used to have. Please contact your pediatrician or a developmental specialist promptly — loss of skills should always be checked soon.",
  "Napansin mong maaaring nawalan ng dating kasanayan ang anak mo. Mangyaring kontakin agad ang pediatrician o developmental specialist — dapat laging masuri agad ang pagkawala ng kasanayan.",
);
