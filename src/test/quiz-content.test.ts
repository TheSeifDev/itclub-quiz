import { describe, expect, it } from "vitest";
import companies from "../../questions.json";

const byName = (name: string) => companies.find((c) => c.name === name);

describe("Playable company question sets", () => {
  it("ships i Fikra and Fließend", () => {
    expect(companies.map((c) => c.name).sort()).toEqual(["Fließend", "i Fikra"]);
  });

  it("i Fikra has ten answerable MCQs with the expected answer key", () => {
    const questions = byName("i Fikra")?.questions ?? [];
    expect(questions).toHaveLength(10);
    expect(questions.map((q) => q.correct_index)).toEqual([1, 1, 0, 1, 1, 1, 1, 1, 1, 0]);
  });

  it("Fließend has three German MCQs with the expected answer key", () => {
    const questions = byName("Fließend")?.questions ?? [];
    expect(questions).toHaveLength(3);
    expect(questions.map((q) => q.correct_index)).toEqual([1, 2, 1]);
    expect(questions[0]?.text).toContain("Stell dich vor!");
  });

  it("every question has four non-empty options", () => {
    for (const company of companies) {
      for (const question of company.questions) {
        expect(question.text.length).toBeGreaterThan(0);
        expect(question.options).toHaveLength(4);
        expect(question.options.every((option) => option.length > 0)).toBe(true);
        expect(question.correct_index).toBeGreaterThanOrEqual(0);
        expect(question.correct_index).toBeLessThan(4);
      }
    }
  });

  it("starts i Fikra with the agent vs chatbot question", () => {
    expect(byName("i Fikra")?.questions[0]?.text).toContain("روبوت المحادثة (chatbot)");
  });
});
