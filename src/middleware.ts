import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { homeFor, redirectFor } from "@/lib/roles";

const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password", "/auth", "/setup", "/invite", "/manifest.webmanifest", "/sw.js", "/offline", "/join", "/pricing", "/terms", "/privacy"];

export async function middleware(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const path = request.nextUrl.pathname;

  if (!url || !key) {
    if (path.startsWith("/setup")) return NextResponse.next();
    return NextResponse.redirect(new URL("/setup", request.url));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data: { user } } = await supabase.auth.getUser();
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));

  if (!user && !isPublic && !path.startsWith("/api")) {
    const login = new URL("/login", request.url);
    if (path !== "/") login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }
  if (!user || path.startsWith("/api") || path.startsWith("/auth")) return response;

  // Signed in: each role gets its own portal. The database enforces the same rules.
  const authPage = path === "/login" || path === "/signup" || path.startsWith("/signup/");
  if (isPublic && !authPage) return response;
  const { data: row } = await supabase.from("users").select("app_role").eq("id", user.id).maybeSingle();
  const role = (row?.app_role as string | undefined) ?? "parent";
  const target = authPage ? homeFor(role) : redirectFor(role, path);
  if (target && target !== path) {
    const res = NextResponse.redirect(new URL(target, request.url));
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};
