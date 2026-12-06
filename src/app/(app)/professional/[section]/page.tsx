import { notFound } from "next/navigation";
import { ProPortalView, SECTIONS, type Section } from "../../pro/ProPortalView";

export const metadata = { title: "Professional portal" };

export default async function ProfessionalSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!SECTIONS.includes(section as Section)) notFound();
  return <ProPortalView section={section as Section} />;
}
