import Link from "next/link";
import { Mascot } from "@/components/mascots/Mascot";

export const metadata = { title: "Page not found" };

/** Friendly 404. "/" sends signed-in users to their own portal and others to log in. */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(circle_at_top_left,#ece6ff_0,transparent_50%),radial-gradient(circle_at_bottom_right,#e1efff_0,transparent_50%)] px-4">
      <div className="card w-full max-w-md p-8 text-center">
        <Mascot kind="bear" mood="think" size={110} className="mx-auto" />
        <h1 className="mt-4 text-2xl font-bold">We couldn&apos;t find that page</h1>
        <p className="mt-2 text-sm text-muted">The link may be mistyped or no longer used. Your account is fine.</p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/" className="btn-primary justify-center">Go to my dashboard</Link>
          <Link href="/login" className="btn-soft justify-center">Log in</Link>
        </div>
      </div>
    </main>
  );
}
