import { redirect } from "next/navigation";

/** Plans now live on Plan & billing; keep this address working for old links and checkout returns. */
export default async function UpgradePage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const { checkout } = await searchParams;
  redirect(checkout ? `/billing?checkout=${encodeURIComponent(checkout)}` : "/billing");
}
