import { ResetPasswordForm } from "@/components/AuthForms";
export const metadata = { title: "Reset password" };
export default function Page() {
  return <main className="mx-auto max-w-md px-4 py-16"><div className="card p-6"><ResetPasswordForm /></div></main>;
}
