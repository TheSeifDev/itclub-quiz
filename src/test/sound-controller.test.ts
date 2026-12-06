import { describe, it, expect, beforeEach } from "vitest";
import { soundController } from "@/lib/soundController";

describe("soundController", () => {
  beforeEach(() => {
    soundController.resetRankCountdown(10);
    soundController.dismissAnswerVideo();
  });

  it("counts down sequentially from 10 to 1 and resets", () => {
    for (let expected = 10; expected >= 1; expected--) {
      expect(soundController.revealNextRank()).toBe(expected);
      expect(soundController.getCurrentRank()).toBe(expected - 1);
    }
    expect(soundController.revealNextRank()).toBeNull();
    soundController.resetRankCountdown();
    expect(soundController.getCurrentRank()).toBe(10);
  });

  it("never repeats the exact same wrong-answer video twice in a row", () => {
    let prev = soundController.triggerWrongAnswerVideo().videoUrl;
    for (let i = 0; i < 20; i++) {
      const next = soundController.triggerWrongAnswerVideo().videoUrl;
      expect(next).not.toBe(prev);
      prev = next;
    }
    soundController.dismissAnswerVideo();
    expect(soundController.getSnapshot().activeAnswerVideo).toBeNull();
  });

  it("never repeats the exact same correct-answer video twice in a row", () => {
    const first = soundController.triggerCorrectAnswerVideo();
    expect(first.isCorrect).toBe(true);
    expect(first.videoUrl).toMatch(/^\/videos\/correct\/[1-5]\.mp4$/);

    let prev = first.videoUrl;
    for (let i = 0; i < 20; i++) {
      const next = soundController.triggerCorrectAnswerVideo();
      expect(next.isCorrect).toBe(true);
      expect(next.videoUrl).not.toBe(prev);
      prev = next.videoUrl;
    }
    soundController.dismissAnswerVideo();
    expect(soundController.getSnapshot().activeAnswerVideo).toBeNull();
  });
});
