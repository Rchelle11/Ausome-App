import { AccountSignupForm } from "@/components/AuthForms";
import { Mascot } from "@/components/mascots/Mascot";

export const metadata = { title: "Parent sign up" };

export default function ParentSignup() {
  return (
    <div className="mx-auto max-w-xl">
      <div className="card relative p-6 sm:p-8">
        <Mascot kind="bunny" mood="happy" size={72} className="absolute -top-10 right-6" />
        <AccountSignupForm type="parent" />
      </div>
      <ol className="mt-5 grid grid-cols-4 gap-2 text-center text-[11px] text-muted" aria-label="What happens next">
        {["Create account", "Confirm email", "Your profile", "Add your child"].map((s, i) => (
          <li key={s} className="rounded-2xl bg-white/70 px-2 py-2"><span className="block font-bold text-lavender-dark">{i + 1}</span>{s}</li>
        ))}
      </ol>
    </div>
  );
}
