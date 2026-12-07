import { describe, it, expect } from "vitest";
import {
  SESSION_SECONDS,
  MAX_QUESTIONS,
  POLL_MS,
  HOST_POLL_MS,
  pointsForAnswer,
  canAnswer,
  answerSchema,
  codeSchema,
  nameSchema,
  normalizeNameKey,
  optionLettersFor,
  isRtlText,
} from "@/lib/quiz-rules";

describe("Event rules", () => {
  it("allows a fifteen minute round", () => expect(SESSION_SECONDS).toBe(900));
  it("caps rounds at ten questions", () => expect(MAX_QUESTIONS).toBe(10));
  it("uses Arabic letters for Arabic questions and Latin letters otherwise", () => {
    expect(optionLettersFor("ما هو الـ DNS؟")[0]).toBe("أ");
    expect(optionLettersFor("Was hast du gestern gemacht?")[0]).toBe("A");
    expect(isRtlText("إيه الفرق بين الـ CV والـ Portfolio؟")).toBe(true);
    expect(isRtlText("What is HTTPS?")).toBe(false);
  });
  it("polls players at 5s and host at 3s", () => {
    expect(POLL_MS).toBe(5000);
    expect(HOST_POLL_MS).toBe(3000);
  });
  it("awards 1000 for an immediate correct answer", () =>
    expect(pointsForAnswer(true, 0)).toBe(1000));
  it("deducts a small time penalty", () => expect(pointsForAnswer(true, 30)).toBe(997));
  it("gives wrong answers zero", () => expect(pointsForAnswer(false, 0)).toBe(0));
  it("rejects answers at the exact deadline", () =>
    expect(canAnswer("open", 900000, 900000)).toBe(false));
  it("rejects closed sessions", () => expect(canAnswer("closed", 900000, 1)).toBe(false));
  it("accepts only four answer choices", () =>
    expect(
      answerSchema.safeParse({
        code: "ABC123",
        questionId: "5a171d4c-1b01-4c50-8b29-0d538f6b1022",
        choice: 4,
      }).success,
    ).toBe(false));
  it("requires a nonempty student name", () =>
    expect(nameSchema.safeParse("   ").success).toBe(false));
  it("strips invisible/control characters and rejects HTML or emoji-only names", () => {
    expect(nameSchema.parse("  Ａｌｉｃｅ\u200B\u202E  ")).toBe("Alice");
    expect(nameSchema.safeParse("<script>alert(1)</script>").success).toBe(false);
    expect(nameSchema.safeParse("🔥🔥🔥").success).toBe(false);
    expect(nameSchema.safeParse("A".repeat(25)).success).toBe(false);
  });
  it("strips bidi control characters (U+202A-U+202E, U+2066-U+2069) before storage", () => {
    const dirty = "\u202A\u202E\u2066سيف\u2069 \u202Bطارق\u202C";
    const cleaned = nameSchema.parse(dirty);
    expect(cleaned).toBe("سيف طارق");
    expect(/[\u202A-\u202E\u2066-\u2069]/.test(cleaned)).toBe(false);
  });
  it("rejects invalid session codes", () => {
    expect(codeSchema.safeParse("ABC12").success).toBe(false);
    expect(codeSchema.safeParse("ABC1234").success).toBe(false);
    expect(codeSchema.safeParse("<script>").success).toBe(false);
    expect(codeSchema.safeParse("ABC234").success).toBe(true);
  });
  it("rejects unknown extra fields on answer payloads", () =>
    expect(
      answerSchema.safeParse({
        code: "ABC123",
        questionId: "5a171d4c-1b01-4c50-8b29-0d538f6b1022",
        choice: 1,
        score: 9999,
      }).success,
    ).toBe(false));
  it("normalizes student name keys case-insensitively with NFKC", () => {
    expect(normalizeNameKey("  Ａｌｉｃｅ\u200B ")).toBe("alice");
    expect(normalizeNameKey("سيف\u202E طارق")).toBe("سيف طارق");
  });
});
