import { AccountSignupForm } from "@/components/AuthForms";
import { Mascot } from "@/components/mascots/Mascot";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Professional sign up" };

export default async function ProfessionalSignup() {
  const supabase = await createClient();
  const { data } = await supabase.from("specialist_categories").select("id,emoji,name_en,position").order("position");
  const categories = (data ?? []).map((c) => ({ id: c.id as string, label: `${c.emoji ?? ""} ${c.name_en}`.trim() }));
  return (
    <div className="mx-auto max-w-xl">
      <div className="card relative p-6 sm:p-8">
        <Mascot kind="elephant" mood="happy" size={72} className="absolute -top-10 right-6" />
        <AccountSignupForm type="professional" categories={categories} />
      </div>
      <div className="mt-5 rounded-3xl bg-white/70 p-4 text-sm text-muted">
        <p className="font-semibold text-ink">What happens next</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Confirm your email.</li>
          <li>Add your licence number, qualifications, clinic, services, schedule and fees.</li>
          <li>Upload your PRC licence and credentials. They are stored privately and seen only by our verification team.</li>
          <li>We review your documents. Your profile is shown to parents only once approved.</li>
        </ol>
      </div>
    </div>
  );
}
