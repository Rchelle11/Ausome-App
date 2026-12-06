import type { Lang } from "@/lib/i18n";

type L = Record<Lang, string>;
const l = (en: string, fil: string): L => ({ en, fil });

/** Current condition names. Older labels (Asperger's, PDD-NOS) are not offered: they are now part of autism spectrum disorder. */
export const CONDITIONS: { key: string; label: L }[] = [
  { key: "asd", label: l("Autism Spectrum Disorder (ASD)", "Autism Spectrum Disorder (ASD)") },
  { key: "adhd", label: l("ADHD", "ADHD") },
  { key: "gdd", label: l("Global Developmental Delay (GDD)", "Global Developmental Delay (GDD)") },
  { key: "speech_language_delay", label: l("Speech or language delay", "Pagkaantala sa pagsasalita o wika") },
  { key: "dld", label: l("Developmental Language Disorder (DLD)", "Developmental Language Disorder (DLD)") },
  { key: "intellectual_disability", label: l("Intellectual disability", "Intellectual disability") },
  { key: "learning_disability", label: l("Learning disability", "Learning disability") },
  { key: "dcd", label: l("Developmental Coordination Disorder (DCD)", "Developmental Coordination Disorder (DCD)") },
  { key: "down_syndrome", label: l("Down syndrome", "Down syndrome") },
  { key: "cerebral_palsy", label: l("Cerebral palsy", "Cerebral palsy") },
  { key: "other", label: l("Other", "Iba pa") },
];
export const conditionLabel = (key: string, other: string | null | undefined, lang: Lang) =>
  key === "other" && other ? other : CONDITIONS.find((c) => c.key === key)?.label[lang] ?? key;

export const INFO_STATUS: Record<string, { label: L; hint: L; tone: "sage" | "sky" | "amber" }> = {
  diagnosed: {
    label: l("Diagnosed", "Na-diagnose"),
    hint: l("A qualified professional gave this diagnosis.", "Isang kwalipikadong propesyonal ang nagbigay ng diagnosis na ito."),
    tone: "sage",
  },
  under_assessment: {
    label: l("Under assessment", "Sinusuri pa"),
    hint: l("Your child is being assessed, or is waiting for an assessment.", "Sinusuri pa ang anak mo, o naghihintay ng assessment."),
    tone: "sky",
  },
  parent_concern: {
    label: l("Parent-observed concern", "Napansin ng magulang"),
    hint: l("Something you have noticed. It is not a diagnosis.", "Isang bagay na napansin mo. Hindi ito diagnosis."),
    tone: "amber",
  },
};
