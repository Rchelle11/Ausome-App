/**
 * One platform, three portals. Each account has one primary role (public.users.app_role),
 * set at sign-up (parent or professional) or by an admin. The database enforces what each
 * role may do; these rules decide which portal pages a role may open.
 */
export type Role = "parent" | "professional" | "reviewer" | "admin" | "therapist";

export const isStaff = (role: string | null | undefined) => role === "admin" || role === "reviewer";
export const isProfessional = (role: string | null | undefined) => role === "professional";

export function homeFor(role: string | null | undefined): string {
  if (isStaff(role)) return "/admin/dashboard";
  if (isProfessional(role)) return "/professional/dashboard";
  return "/parent/dashboard";
}

const startsWith = (path: string, prefix: string) => path === prefix || path.startsWith(prefix + "/");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pages a professional account may open (everything parent-only is closed). */
const PROFESSIONAL_ALLOWED = ["/professional", "/pro", "/messages", "/notifications", "/settings", "/support", "/community", "/reset-password"];
/** Pages only professionals (or staff) may open. */
const PROFESSIONAL_ONLY = ["/professional", "/pro"];
const STAFF_ONLY = ["/admin"];

/**
 * Where a signed-in user with `role` should be sent instead of `path`, or null if they may stay.
 * API routes check roles themselves and are not routed here.
 */
export function redirectFor(role: string | null | undefined, path: string): string | null {
  const home = homeFor(role);
  if (path === "/") return home;

  if (STAFF_ONLY.some((p) => startsWith(path, p))) return isStaff(role) ? null : home;
  if (isStaff(role)) return null;

  if (isProfessional(role)) {
    if (PROFESSIONAL_ALLOWED.some((p) => startsWith(path, p))) return null;
    // A professional may preview their own public listing
    const m = /^\/specialists\/([^/]+)$/.exec(path);
    if (m && UUID.test(m[1])) return null;
    return home;
  }

  // Parents (and older 'therapist' rows, which use the parent portal)
  if (PROFESSIONAL_ONLY.some((p) => startsWith(path, p))) return home;
  return null;
}
