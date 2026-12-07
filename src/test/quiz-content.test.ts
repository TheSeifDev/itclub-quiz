import { describe, expect, it } from "vitest";
import companies from "../../questions.json";

describe("Playable company question sets", () => {
  it("ships exactly one company: i Fikra", () => {
    expect(companies).toHaveLength(1);
    expect(companies[0]?.name).toBe("i Fikra");
  });

  it("has ten answerable MCQs with the expected answer key", () => {
    const questions = companies[0]?.questions ?? [];
    expect(questions).toHaveLength(10);
    expect(questions.map((q) => q.correct_index)).toEqual([1, 1, 0, 1, 1, 1, 1, 1, 1, 0]);
    for (const question of questions) {
      expect(question.text.length).toBeGreaterThan(0);
      expect(question.options).toHaveLength(4);
      expect(question.options.every((option) => option.length > 0)).toBe(true);
      expect(question.correct_index).toBeGreaterThanOrEqual(0);
      expect(question.correct_index).toBeLessThan(4);
    }
  });

  it("starts with the agent vs chatbot question", () => {
    expect(companies[0]?.questions[0]?.text).toContain("روبوت المحادثة (chatbot)");
  });
});
