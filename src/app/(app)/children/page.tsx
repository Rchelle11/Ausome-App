import { CHILD_LIMIT } from "@/lib/plans";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getChildren, getPlan, getSession, signedUrl } from "@/lib/session";
import { ageFromBirthday } from "@/lib/utils";
import { PageHeader } from "@/components/ui/server";
import { Badge, EmptyState } from "@/components/ui";
import { DemoButton } from "./DemoButton";

export const metadata = { title: "My Children" };

export default async function ChildrenPage() {
  const { user } = await getSession();
  const [{ children }, plan] = await Promise.all([getChildren(), getPlan()]);
  const photos = await Promise.all(children.map((c) => signedUrl(c.photo_path)));
  const tier = plan.plus ? "plus" : "free";
  const limit = CHILD_LIMIT[tier];
  const owned = children.filter((c) => c.owner_id === user.id && !c.is_demo).length;
  return (
    <div>
      <PageHeader title="My Children" emoji="👶" subtitle={`Your ${tier === "plus" ? "Plus" : "Free"} plan includes ${limit === 1 ? "1 child profile" : `${limit} child profiles`} (${owned} used). Children shared with you appear here too.`}
        actions={<>{owned < limit ? <Link href="/children/new" className="btn-primary"><Plus className="h-4 w-4" />Add a child</Link> : <Link href="/billing" className="btn-secondary">{tier === "plus" ? "Plan limit reached" : "Upgrade to Plus"}</Link>}<DemoButton /></>} />
      {tier === "free" && owned >= limit && (
        <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 bg-lavender-soft">
          <p className="font-medium">Want to add another child profile? Upgrade to LittleSteps Plus.</p>
          <Link href="/billing" className="btn-primary">Upgrade to Plus</Link>
        </div>
      )}
      {children.length === 0 ? (
        <EmptyState icon="👶" title="No child profiles yet" hint="Create a profile to start tracking, or load a clearly-labelled demo profile to explore." action={<Link href="/children/new" className="btn-primary">Add a child</Link>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {children.map((c, i) => (
            <Link key={c.id} href={`/children/${c.id}`} className="card flex items-center gap-4 transition hover:-translate-y-0.5">
              {photos[i] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photos[i]!} alt="" className="h-16 w-16 rounded-2xl object-cover" />
              ) : <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-pink text-2xl font-bold text-[#9a4566]">{c.name[0]}</span>}
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="text-sm text-muted">{ageFromBirthday(c.birthday).label}</p>
                <div className="mt-1 flex gap-1">{c.is_demo && <Badge tone="amber">Demo</Badge>}{c.owner_id !== user.id && <Badge tone="sky">Shared with you</Badge>}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
