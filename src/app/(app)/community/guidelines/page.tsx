import Link from "next/link";
import { getCommunity } from "@/lib/community/data";
import { CommunityShell, Guidelines } from "../_ui";

export const metadata = { title: "Community guidelines" };

export default async function GuidelinesPage() {
  const { fil, t } = await getCommunity();
  return (
    <CommunityShell tab={null}>
      <h2 className="h2 mb-3">{t.guidelines}</h2>
      <Guidelines fil={fil} />
      <section className="card mt-4 space-y-2 text-sm">
        <h3 className="font-semibold">{fil ? "Paano gumagana ang pag-report" : "How reporting works"}</h3>
        <ol className="list-decimal space-y-1 pl-5">
          {(fil ? [
            "Pindutin ang ⋯ sa post o ang I-report sa komento, at piliin ang dahilan.",
            "Ang mga report tungkol sa panganib sa bata, pananakit sa sarili, o mapanganib na lunas ay inuuna ng mga moderator.",
            "Kapag tatlong miyembro ang nag-report sa isang post, awtomatiko itong itatago hanggang masuri.",
            "Puwedeng tanggalin ng moderator ang post o komento, o i-pause ang pag-post ng isang miyembro. Naka-log ang bawat desisyon.",
          ] : [
            "Tap ⋯ on a post, or Report on a comment, and choose a reason.",
            "Reports about a child in danger, self-harm, or dangerous treatments go to the top of the moderators' queue.",
            "When three members report the same post, it is hidden automatically until a moderator reviews it.",
            "Moderators can remove posts or comments, or pause a member's posting. Every decision is logged.",
          ]).map((x) => <li key={x}>{x}</li>)}
        </ol>
        <p className="rounded-xl bg-red-50 p-3 text-red-800">{fil
          ? "Kung may panganib ngayon mismo, huwag maghintay sa report: tumawag sa 911. Batang nasa panganib: Bantay Bata 163. Krisis sa kalusugang pangkaisipan: NCMH 1553."
          : "If someone is in danger right now, don't wait for a report: call 911. Child at risk: Bantay Bata 163. Mental health crisis: NCMH 1553."}</p>
      </section>
      <Link href="/community" className="btn-ghost mt-4 -ml-3">← {t.back}</Link>
    </CommunityShell>
  );
}
