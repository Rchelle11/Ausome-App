import { describe, expect, it } from "vitest";
import { ageBand, buildSummary, questionsForAge, type Question } from "./summary";

const qs: Question[] = [
  { id: "1", key: "responds_name", domain: "social", kind: "skill", text: "Responds to name" },
  { id: "2", key: "gestures", domain: "gestures", kind: "skill", text: "Uses gestures" },
  { id: "3", key: "sensory_reactions", domain: "sensory", kind: "difference", text: "Strong sensory reactions" },
  { id: "4", key: "loss_of_skills", domain: "regression", kind: "regression", text: "Lost skills" },
];

describe("buildSummary", () => {
  it("groups answers without scores or labels", () => {
    const s = buildSummary(qs, [
      { question_id: "1", answer: "consistently", notes: null },
      { question_id: "2", answer: "not_yet", notes: " waves sometimes at grandma " },
      { question_id: "3", answer: "not_yet", notes: null },
    ], 20);
    expect(s.developing.map((d) => d.key)).toEqual(["responds_name"]);
    expect(s.observe.map((d) => d.key)).toEqual(["gestures"]);
    expect(s.notes).toEqual([{ key: "gestures", text: "Uses gestures", note: "waves sometimes at grandma" }]);
    expect(s.regression).toBe(false);
    expect(s.answered).toBe(3);
    expect(s.total).toBe(4);
    expect(s.age_band).toBe("18-24m");
    expect(s.next_steps).toContain("talk_pediatrician");
    expect(s.next_steps).not.toContain("prompt_assessment");
    // nothing resembling a score or probability
    expect(Object.keys(s).sort()).toEqual(["age_band", "age_months", "answered", "developing", "next_steps", "notes", "observe", "regression", "topics", "total"]);
  });

  it("flags loss of skills for prompt assessment, first in the list", () => {
    const s = buildSummary(qs, [
      { question_id: "2", answer: "sometimes", notes: null },
      { question_id: "4", answer: "sometimes", notes: null },
    ], 30);
    expect(s.regression).toBe(true);
    expect(s.observe[0].key).toBe("loss_of_skills");
    expect(s.next_steps[0]).toBe("prompt_assessment");
    expect(s.next_steps).toContain("find_specialist");
  });

  it("treats 'not applicable' as answered but not observed", () => {
    const s = buildSummary(qs, [{ question_id: "3", answer: "not_applicable", notes: null }], 40);
    expect(s.observe).toEqual([]);
    expect(s.next_steps).toEqual(["keep_observing", "learn_more"]);
  });
});

describe("age helpers", () => {
  it("bands ages", () => {
    expect(ageBand(0)).toBe("0-6m");
    expect(ageBand(11)).toBe("6-12m");
    expect(ageBand(59)).toBe("4-5y");
    expect(ageBand(80)).toBe("5-6y");
  });
  it("filters questions by age", () => {
    const list = [{ min_age_months: 2, max_age_months: 12 }, { min_age_months: 24, max_age_months: 96 }];
    expect(questionsForAge(list, 6)).toHaveLength(1);
    expect(questionsForAge(list, 12)).toHaveLength(0);
    expect(questionsForAge(list, 30)).toHaveLength(1);
  });
});
