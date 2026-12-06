import Link from "next/link";
import { Phone } from "lucide-react";
import { getSession } from "@/lib/session";
import { PageHeader } from "@/components/ui/server";
import { Badge } from "@/components/ui";
import { AffirmationCard } from "@/components/AffirmationCard";
import { Breathing } from "@/components/Breathing";

export const metadata = { title: "For you" };

export default async function ForYouPage() {
  const { supabase, profile } = await getSession();
  const fil = profile.language === "fil";
  const { data } = await supabase.from("educational_content")
    .select("slug,title,summary,category,content_type")
    .eq("status", "published")
    .or("category.in.(parent_wellbeing,autism),slug.in.(crying,meltdowns,sensory-overload)")
    .order("title");
  const items = data ?? [];
  const wellbeing = items.filter((a) => a.category === "parent_wellbeing");
  const autism = items.filter((a) => a.category === "autism");
  const guides = items.filter((a) => a.content_type === "calm_guide");
  const day = Math.floor(Date.now() / 86400000);

  const ArticleList = ({ list }: { list: typeof items }) => (
    <ul className="grid gap-3 md:grid-cols-2">
      {list.map((a) => (
        <li key={a.slug}>
          <Link href={a.content_type === "calm_guide" ? `/calmsteps/guides/${a.slug}` : `/learn/${a.slug}`} className="card block h-full p-4 transition hover:-translate-y-0.5">
            <p className="font-semibold">{a.title}</p>
            {a.summary && <p className="mt-1 text-sm text-muted">{a.summary}</p>}
            {a.content_type === "calm_guide" && <Badge tone="sky" className="mt-2">CalmSteps</Badge>}
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-8">
      <PageHeader title={fil ? "Para sa Iyo" : "For You"} emoji="💜"
        subtitle={fil ? "Para sa magulang: pampalakas-loob, sandaling pahinga, at pag-aaral tungkol sa autism." : "For you, the parent: encouragement, a moment to breathe, and learning about autism."} />

      <AffirmationCard lang={profile.language} startIndex={day} />

      <section>
        <h2 className="h2 mb-3">{fil ? "Okay lang ang nararamdaman mo" : "It's okay to feel this way"}</h2>
        <ArticleList list={wellbeing} />
      </section>

      <Link href="/community" className="card flex items-center gap-4 bg-gradient-to-br from-lavender-soft to-pink/60 p-5 transition hover:-translate-y-0.5">
        <span className="text-4xl" aria-hidden>🤝</span>
        <span>
          <span className="block font-bold">Parent Circle</span>
          <span className="block text-sm text-muted">{fil ? "Hindi ka nag-iisa. Magtanong at magbahagi kasama ang ibang magulang (opsyonal)." : "You are not alone. Ask and share with other parents (optional)."}</span>
        </span>
      </Link>

      <section className="card">
        <h2 className="h2">{fil ? "Isang minutong paghinga" : "Take one minute to breathe"}</h2>
        <p className="mt-1 text-sm text-muted">{fil ? "Huminga papasok nang 4 na segundo, palabas nang 6. Puwede mo rin itong gawin kasama ang anak mo." : "In for 4 seconds, out for 6. You can do this with your child too."}</p>
        <Breathing lang={profile.language} />
      </section>

      <section>
        <h2 className="h2 mb-3">{fil ? "Kapag umiiyak o nag-meltdown ang anak mo" : "When your child is crying or overwhelmed"}</h2>
        <Link href="/help-now" className="card mb-3 flex items-center gap-3 p-4 transition hover:-translate-y-0.5"><span className="text-3xl" aria-hidden>🧭</span><span><span className="block font-semibold">{fil ? "Ano ang gagawin? — nanghahampas, nagtatantrum, umiiyak at iba pa" : "What to do? — hitting, tantrums, crying and more"}</span><span className="block text-sm text-muted">{fil ? "Maiikling hakbang para sa mahirap na sandali" : "Quick steps for hard moments"}</span></span></Link>
        <ArticleList list={guides} />
      </section>

      <section>
        <h2 className="h2 mb-3">{fil ? "Pag-unawa sa autism" : "Understanding autism"}</h2>
        <ArticleList list={autism} />
        <Link href="/learn" className="btn-ghost mt-2 -ml-3">{fil ? "Lahat ng artikulo para sa magulang →" : "All parent articles →"}</Link>
      </section>

      <section className="rounded-[var(--radius-card)] bg-amber-50 p-5 text-sm leading-relaxed text-amber-900 shadow-[var(--shadow-soft)]">
        <h2 className="mb-1 flex items-center gap-2 font-semibold"><Phone className="h-4 w-4" />{fil ? "Kapag sobra na ang bigat" : "When it feels like too much"}</h2>
        <p>{fil
          ? "Kung ilang linggo ka nang malungkot, balisa o pagod na pagod, kausapin ang iyong doktor. Mahalaga rin ang kalusugan mo."
          : "If you have felt low, anxious or exhausted for weeks, please talk to your doctor. Your health matters too."}</p>
        <p className="mt-2">{fil
          ? "Kung pakiramdam mo ay masasaktan mo ang sarili mo o ang anak mo, tumawag agad sa 911. NCMH Crisis Hotline: 1553 (libre). Tingnan ang ncmh.gov.ph para sa iba pang numero."
          : "If you feel you might hurt yourself or your child, call 911 right away. NCMH Crisis Hotline (Philippines): 1553 (toll-free). See ncmh.gov.ph for its other numbers."}</p>
      </section>

      <p className="text-xs text-muted">{fil
        ? "Ang mga artikulong ito ay pangkalahatang impormasyon mula sa mga nakalistang source at hindi pa nasusuri ng isang lisensyadong propesyonal."
        : "These articles are general information drafted from the listed sources and have not yet been reviewed by a licensed professional."}</p>
    </div>
  );
}
