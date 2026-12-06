import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { Mascot } from "@/components/mascots/Mascot";
import { OnboardingForm } from "./OnboardingForm";

export const metadata = { title: "Welcome" };

const STEPS = [
  { en: "Verify your email", fil: "I-verify ang email" },
  { en: "Your parent profile", fil: "Ang parent profile mo" },
  { en: "Add your first child", fil: "Idagdag ang unang anak" },
  { en: "Your dashboard", fil: "Ang dashboard mo" },
];

export default async function ParentOnboarding() {
  const { supabase, user, profile, appUser } = await getSession();
  if (appUser.app_role !== "parent") redirect("/");
  const { data } = await supabase.from("parent_profiles").select("onboarding_completed").eq("user_id", user.id).maybeSingle();
  if (data?.onboarding_completed) redirect("/parent/dashboard");
  const fil = profile.language === "fil";
  return (
    <div className="mx-auto max-w-xl">
      <section className="hero-purple relative mb-5 overflow-hidden rounded-[2rem] p-6 text-white shadow-[var(--shadow-lift)]">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white/85">{fil ? "Maligayang pagdating sa LittleSteps!" : "Welcome to LittleSteps!"}</p>
            <h1 className="text-2xl font-extrabold">{fil ? "Ihanda natin ang account mo" : "Let's set up your account"}</h1>
            <p className="mt-1 text-sm text-white/85">{fil ? "Dalawang mabilis na hakbang lang." : "Just two quick steps."}</p>
          </div>
          <Mascot kind="bear" mood="wave" size={96} />
        </div>
      </section>
      <ol className="mb-5 grid grid-cols-4 gap-1.5 text-center text-[11px] font-bold">
        {STEPS.map((s, i) => (
          <li key={s.en} className={i === 1 ? "rounded-2xl bg-lavender-strong px-1 py-2 text-white" : i < 1 ? "rounded-2xl bg-sage px-1 py-2 text-[#2f6b47]" : "rounded-2xl bg-white px-1 py-2 text-muted"}>
            {i < 1 ? "✓ " : ""}{fil ? s.fil : s.en}
          </li>
        ))}
      </ol>
      <div className="card p-6"><OnboardingForm initial={{ display_name: profile.display_name, phone: profile.phone, language: profile.language }} /></div>
    </div>
  );
}
