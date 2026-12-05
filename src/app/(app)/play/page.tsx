import { ExternalLink } from "lucide-react";
import { getSession } from "@/lib/session";
import { PageHeader } from "@/components/ui/server";
import { Games } from "@/components/play/Games";

export const metadata = { title: "Play" };

export default async function PlayPage() {
  const { profile } = await getSession();
  const fil = profile.language === "fil";
  return (
    <div>
      <PageHeader title={fil ? "Laro" : "Play"} emoji="🧸"
        subtitle={fil
          ? "Mga simpleng laro na kalmado: walang orasan, walang talo, at walang tunog maliban kung bubuksan mo."
          : "Simple, calm games: no timers, no losing, and no sound unless you turn it on."} />
      <Games lang={profile.language} />
      <details className="card mt-6">
        <summary className="cursor-pointer font-semibold">{fil ? "Para sa magulang: paano maglaro nang magkasama" : "For parents: how to play together"}</summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
          <li>{fil ? "Maglaro nang magkasama. Ituro, pangalanan, at ipagdiwang ang bawat subok." : "Play together. Point, name things, and celebrate every try."}</li>
          <li>{fil ? "Maiikling sesyon lang (mga 5–10 minuto). Huminto kapag pagod o naiinis na ang anak mo." : "Keep sessions short (about 5–10 minutes). Stop when your child seems tired or upset."}</li>
          <li>{fil ? "Gamitin ang \"Tapos na\" para maging malinaw ang pagtatapos. Maaari mo ring ipakita ang \"all done\" card sa AAC board." : "Use the \"All done\" button so the ending is clear. You can also show the \"all done\" card on the AAC board."}</li>
          <li>{fil ? "Ang mga totoong laruan, kanta at paglalaro sa labas ay mas mahalaga pa rin kaysa screen." : "Real toys, songs and outdoor play still matter more than screens."}</li>
          <li>
            {fil
              ? "Ayon sa WHO: walang sedentary screen time para sa wala pang 2 taong gulang; para sa edad 2–4, hindi hihigit sa 1 oras bawat araw — mas kaunti, mas mabuti."
              : "The WHO recommends no sedentary screen time for children under 2, and no more than 1 hour a day for ages 2–4 — less is better."}{" "}
            <a className="inline-flex items-center gap-1 text-lavender-dark underline" target="_blank" rel="noreferrer"
              href="https://www.who.int/news/item/24-04-2019-to-grow-up-healthy-children-need-to-sit-less-and-play-more">WHO<ExternalLink className="h-3 w-3" /></a>
          </li>
        </ul>
      </details>
    </div>
  );
}
