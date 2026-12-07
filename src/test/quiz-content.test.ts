import { describe, expect, it } from "vitest";
import companies from "../../questions.json";

const byName = (name: string) => companies.find((c) => c.name === name);

describe("Playable company question sets", () => {
  it("ships i Fikra, Fließend and Take Offer", () => {
    expect(companies.map((c) => c.name).sort()).toEqual(["Fließend", "Take Offer", "i Fikra"]);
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

  it("Take Offer has ten Arabic MCQs with three options and the expected answer key", () => {
    const questions = byName("Take Offer")?.questions ?? [];
    expect(questions).toHaveLength(10);
    expect(questions.map((q) => q.correct_index)).toEqual([1, 2, 0, 1, 1, 0, 1, 1, 0, 0]);
    expect(questions.every((q) => q.options.length === 3)).toBe(true);
    expect(questions[0]?.text).toContain("Programming Framework");
    expect(questions[9]?.options[0]).toContain("Portfolio");
  });

  it("every question has three or four non-empty options", () => {
    for (const company of companies) {
      for (const question of company.questions) {
        expect(question.text.length).toBeGreaterThan(0);
        expect(question.options.length).toBeGreaterThanOrEqual(3);
        expect(question.options.length).toBeLessThanOrEqual(4);
        expect(question.options.every((option) => option.length > 0)).toBe(true);
        expect(question.correct_index).toBeGreaterThanOrEqual(0);
        expect(question.correct_index).toBeLessThan(question.options.length);
      }
    }
  });

  it("starts i Fikra with the agent vs chatbot question", () => {
    expect(byName("i Fikra")?.questions[0]?.text).toContain("روبوت المحادثة (chatbot)");
  });
});
