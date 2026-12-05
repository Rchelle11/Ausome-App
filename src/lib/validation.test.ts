import { describe, expect, it } from "vitest";
import { buildSchema } from "./validation";
import { MODULES } from "./modules";
import { ageFromBirthday } from "./utils";

describe("module validation", () => {
  const meals = buildSchema(MODULES.meals);
  it("accepts a valid meal and nulls empty optional fields", () => {
    const r = meals.safeParse({ meal_type: "lunch", occurred_at: new Date().toISOString(), foods_offered: "rice", foods_accepted: "", duration_min: "15", temperature: "" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.foods_accepted).toBeNull();
      expect(r.data.duration_min).toBe(15);
      expect(r.data.temperature).toBeNull();
    }
  });
  it("rejects unknown select values and missing required fields", () => {
    expect(meals.safeParse({ meal_type: "brunch", occurred_at: new Date().toISOString(), foods_offered: "x" }).success).toBe(false);
    expect(meals.safeParse({ meal_type: "lunch", occurred_at: new Date().toISOString(), foods_offered: "" }).success).toBe(false);
  });
  it("enforces rating bounds", () => {
    const b = buildSchema(MODULES.behavior);
    expect(b.safeParse({ behavior_type: "crying", occurred_at: new Date().toISOString(), intensity: 9 }).success).toBe(false);
    expect(b.safeParse({ behavior_type: "crying", occurred_at: new Date().toISOString(), intensity: 3, uncertain: "on" }).success).toBe(true);
  });
  it("every module select default is a valid option", () => {
    for (const mod of Object.values(MODULES)) for (const f of mod.fields) {
      if (f.type === "select" && typeof f.default === "string") expect(f.options?.some((o) => o.value === f.default)).toBe(true);
    }
  });
});

describe("age", () => {
  it("formats years and months", () => {
    expect(ageFromBirthday("2022-01-15", new Date("2024-04-20")).label).toBe("2 years 3 months");
    expect(ageFromBirthday("2024-04-10", new Date("2024-04-20")).label).toBe("10 days");
  });
});
