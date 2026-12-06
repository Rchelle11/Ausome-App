import { describe, expect, it } from "vitest";
import { homeFor, redirectFor } from "./roles";

describe("role portals", () => {
  it("sends each role to its own dashboard", () => {
    expect(homeFor("parent")).toBe("/parent/dashboard");
    expect(homeFor("professional")).toBe("/professional/dashboard");
    expect(homeFor("admin")).toBe("/admin/dashboard");
    expect(homeFor("reviewer")).toBe("/admin/dashboard");
    expect(homeFor(null)).toBe("/parent/dashboard");
    for (const r of ["parent", "professional", "admin"]) expect(redirectFor(r, "/")).toBe(homeFor(r));
  });

  it("keeps parents out of professional and admin pages", () => {
    expect(redirectFor("parent", "/professional/dashboard")).toBe("/parent/dashboard");
    expect(redirectFor("parent", "/pro/register")).toBe("/parent/dashboard");
    expect(redirectFor("parent", "/admin")).toBe("/parent/dashboard");
    expect(redirectFor("parent", "/admin/dashboard")).toBe("/parent/dashboard");
    expect(redirectFor("parent", "/my-child")).toBeNull();
    expect(redirectFor("parent", "/specialists/search")).toBeNull();
    expect(redirectFor("parent", "/products")).toBeNull();
  });

  it("keeps professionals out of parent and admin pages", () => {
    for (const p of ["/dashboard", "/parent/dashboard", "/my-child", "/children/new", "/assistant", "/billing", "/specialists", "/specialists/search", "/admin"])
      expect(redirectFor("professional", p)).toBe("/professional/dashboard");
    for (const p of ["/professional/dashboard", "/professional/schedule", "/pro/register", "/messages", "/messages/abc", "/settings", "/community"])
      expect(redirectFor("professional", p)).toBeNull();
    expect(redirectFor("professional", "/specialists/3f2504e0-4f89-11d3-9a0c-0305e82c3301")).toBeNull();
    expect(redirectFor("professional", "/specialists/3f2504e0-4f89-11d3-9a0c-0305e82c3301/book")).toBe("/professional/dashboard");
  });

  it("lets staff open the admin portal", () => {
    expect(redirectFor("admin", "/admin/dashboard")).toBeNull();
    expect(redirectFor("reviewer", "/admin")).toBeNull();
    expect(redirectFor("admin", "/specialists/search")).toBeNull();
  });
  it("lets every role set a new password", () => {
    for (const r of ["parent", "professional", "admin", "reviewer"]) expect(redirectFor(r, "/reset-password")).toBeNull();
  });
  it("sends every staff role to the Admin Portal and keeps others out", () => {
    for (const r of ["manager", "viewer", "reviewer"]) {
      expect(homeFor(r)).toBe("/admin/dashboard");
      expect(redirectFor(r, "/admin?tab=users")).toBeNull();
    }
    expect(redirectFor("parent", "/admin")).toBe("/parent/dashboard");
    expect(redirectFor("professional", "/admin/dashboard")).toBe("/professional/dashboard");
  });
});
