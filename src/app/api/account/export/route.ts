import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Downloads everything the signed-in user owns as JSON (right of access, Data Privacy Act). */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) {
    const limited = /EXPORT_RATE_LIMIT/.test(error.message);
    return NextResponse.json({ error: limited ? "You've downloaded your data several times this hour. Please try again later." : "Export failed. Please try again." }, { status: limited ? 429 : 500 });
  }
  const name = `littlesteps-data-${new Date().toISOString().slice(0, 10)}.json`;
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
