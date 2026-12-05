import { describe, expect, it } from "vitest";
import { detectEmergency, trimHistory } from "./safety";

describe("emergency detection", () => {
  it("flags emergencies in English and Filipino", () => {
    expect(detectEmergency("my son is choking on a grape")).toBe(true);
    expect(detectEmergency("She had a seizure this morning")).toBe(true);
    expect(detectEmergency("nakalunok siya ng battery")).toBe(true);
    expect(detectEmergency("hindi makahinga ang anak ko")).toBe(true);
  });
  it("does not flag routine questions", () => {
    expect(detectEmergency("How can I help with transitions after the playground?")).toBe(false);
    expect(detectEmergency("He breathes deeply when calm")).toBe(false);
  });
});

describe("history trimming", () => {
  it("starts with a user turn", () => {
    const h = trimHistory([{ role: "user", content: "a" }, { role: "assistant", content: "b" }, { role: "user", content: "c" }], 2);
    expect(h[0].role).toBe("user");
    expect(h).toHaveLength(1);
  });
});
