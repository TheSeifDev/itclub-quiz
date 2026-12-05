import { describe, expect, it } from "vitest";
import companies from "../../questions.json";
describe("Playable company question sets", () => {
  it("provides six company rounds", () => expect(companies).toHaveLength(6));
  for (const company of companies) {
    it(`${company.name} has exactly ten answerable MCQs`, () => {
      expect(company.questions).toHaveLength(10);
      for (const question of company.questions) {
        expect(question.options).toHaveLength(4);
        expect(question.correct_index).toBeGreaterThanOrEqual(0);
        expect(question.correct_index).toBeLessThan(4);
      }
    });
  }
});
