import type { Lang } from "@/lib/i18n";

/** Short, gentle notes for parents. Shown on the dashboard and the For You page. */
export const AFFIRMATIONS: { en: string; fil: string }[] = [
  { en: "It's okay to feel tired. You are doing so much.", fil: "Okay lang mapagod. Napakarami mong ginagawa." },
  { en: "Your child's hard moments are not your failure.", fil: "Ang mahihirap na sandali ng anak mo ay hindi mo kabiguan." },
  { en: "When your child is upset, they are having a hard time — not giving you a hard time.", fil: "Kapag umiiyak o nagagalit ang anak mo, nahihirapan siya — hindi ka niya pinahihirapan." },
  { en: "Small steps are still steps.", fil: "Maliit man na hakbang, hakbang pa rin." },
  { en: "You know your child better than anyone.", fil: "Ikaw ang pinakakilala sa anak mo." },
  { en: "Rest is not selfish. A rested parent has more to give.", fil: "Hindi pagiging makasarili ang magpahinga. Mas marami kang maibibigay kapag nakapagpahinga ka." },
  { en: "You don't have to be perfect to be a wonderful parent.", fil: "Hindi mo kailangang maging perpekto para maging mabuting magulang." },
  { en: "It's okay to ask for help. That is strength, not weakness.", fil: "Okay lang humingi ng tulong. Lakas iyan, hindi kahinaan." },
  { en: "Today was hard. Tomorrow is a new start.", fil: "Mahirap ang araw na ito. Bagong simula bukas." },
  { en: "Your love is felt, even on days it isn't said back.", fil: "Nararamdaman ang pagmamahal mo, kahit hindi ito nasasabi pabalik." },
  { en: "Your feelings are valid. You are allowed to feel sad, worried or overwhelmed.", fil: "Totoo at mahalaga ang nararamdaman mo. Okay lang malungkot, mag-alala o mapagod." },
  { en: "You are learning together, one little step at a time.", fil: "Sabay kayong natututo, isang maliit na hakbang sa bawat araw." },
];

export function affirmationOfTheDay(lang: Lang, date = new Date()): string {
  const day = Math.floor(date.getTime() / 86400000);
  return AFFIRMATIONS[day % AFFIRMATIONS.length][lang];
}
