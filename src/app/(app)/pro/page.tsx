import { redirect } from "next/navigation";

const MAP: Record<string, string> = { overview: "dashboard", bookings: "appointments", requests: "appointments", shares: "shared" };

/** Older portal links (/pro?tab=…) now live under /professional. */
export default async function ProRedirect({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  redirect(`/professional/${tab ? MAP[tab] ?? tab : "dashboard"}`);
}
