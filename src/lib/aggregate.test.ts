import { describe, expect, it } from "vitest";
import { countBy, countByDay, lastNMonths } from "./aggregate";

describe("aggregate", () => {
  it("counts by day within window", () => {
    const today = new Date().toISOString();
    const rows = countByDay([{ at: today, t: "a" }, { at: today, t: "b" }, { at: "2000-01-01", t: "a" }], "at", 7, "t");
    expect(rows).toHaveLength(7);
    expect(rows[6].a).toBe(1);
    expect(rows[6].b).toBe(1);
  });
  it("counts by field", () => {
    expect(countBy([{ k: "x" }, { k: "x" }, { k: "y" }], "k")[0]).toEqual({ name: "x", value: 2 });
  });
  it("returns n months ending this month", () => {
    const m = lastNMonths(3);
    expect(m).toHaveLength(3);
    expect(m[2]).toBe(new Date().toISOString().slice(0, 7));
  });
});
