import { ResetPasswordForm } from "@/components/AuthForms";
export const metadata = { title: "Set your password" };
export default async function Page({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  return <main className="mx-auto max-w-md px-4 py-16"><div className="card p-6"><ResetPasswordForm welcome={welcome === "1"} /></div></main>;
}
