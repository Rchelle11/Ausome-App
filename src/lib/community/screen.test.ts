import { describe, expect, it } from "vitest";
import { screenText, TITLE_IN_NAME } from "./screen";

describe("community screening", () => {
  it("flags dangerous treatments", () => {
    expect(screenText("Has anyone tried MMS?")).toBe("dangerous_treatment");
    expect(screenText("This will cure autism")).toBe("dangerous_treatment");
  });
  it("flags medication doses", () => {
    expect(screenText("Give 5 mg at night")).toBe("medication_dose");
  });
  it("flags diagnosing another child", () => {
    expect(screenText("Your son definitely has autism.")).toBe("possible_diagnosis");
    expect(screenText("Sounds like ADHD to me")).toBe("possible_diagnosis");
    expect(screenText("Mukhang autism yan")).toBe("possible_diagnosis");
  });
  it("flags phone numbers and e-mails", () => {
    expect(screenText("Text me 0917 123 4567")).toBe("personal_info");
    expect(screenText("mail me at a.b@example.com")).toBe("personal_info");
  });
  it("lets ordinary sharing through", () => {
    expect(screenText("My son said mama today! We practised with his favourite toy car.")).toBeNull();
    expect(screenText("Our speech therapist suggested picture cards. It helped us.")).toBeNull();
    expect(screenText("He is 3 years old and loves trains")).toBeNull();
  });
  it("blocks professional titles in display names", () => {
    expect(TITLE_IN_NAME.test("Dr. Ana")).toBe(true);
    expect(TITLE_IN_NAME.test("Mama Ana")).toBe(false);
    expect(TITLE_IN_NAME.test("Otto")).toBe(false);
  });
});
