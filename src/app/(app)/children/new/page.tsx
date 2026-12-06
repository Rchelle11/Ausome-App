import Link from "next/link";
import { PageHeader } from "@/components/ui/server";
import { ChildForm } from "@/components/children/ChildForm";
import { getPlan, getSession } from "@/lib/session";
import { CHILD_LIMIT } from "@/lib/plans";

export const metadata = { title: "Add a child" };

export default async function NewChildPage() {
  const { supabase, user } = await getSession();
  const plan = await getPlan();
  const { count } = await supabase.from("child_profiles").select("id", { count: "exact", head: true }).eq("owner_id", user.id).eq("archived", false).eq("is_demo", false);
  const full = (count ?? 0) >= CHILD_LIMIT[plan.plus ? "plus" : "free"];
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Add a child" emoji="🌱" subtitle="Only the name and birthday are required. You can add everything else later." />
      {full ? (
        <div className="card text-center">
          {plan.plus ? (
            <p className="font-medium">You&apos;ve reached the {CHILD_LIMIT.plus} child profile limit. Your existing profiles are not affected.</p>
          ) : (
            <>
              <p className="text-lg font-semibold">Want to add another child profile? Upgrade to LittleSteps Plus.</p>
              <p className="mt-1 text-sm text-muted">Free includes 1 child profile. Your existing records are always kept.</p>
              <Link href="/billing" className="btn-primary mt-4 inline-flex">Upgrade to Plus</Link>
            </>
          )}
        </div>
      ) : <div className="card"><ChildForm /></div>}
    </div>
  );
}
