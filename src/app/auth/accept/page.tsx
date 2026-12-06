import { Suspense } from "react";
import { AcceptInvite } from "./AcceptInvite";

export const metadata = { title: "Accept invitation" };

export default function Page() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(circle_at_top_left,#ece6ff_0,transparent_50%),radial-gradient(circle_at_bottom_right,#e1efff_0,transparent_50%)] px-4">
      <div className="card w-full max-w-md p-6 text-center sm:p-8"><Suspense><AcceptInvite /></Suspense></div>
    </main>
  );
}
