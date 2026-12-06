import { describe, it, expect, beforeEach } from "vitest";
import { soundController } from "@/lib/soundController";

describe("soundController", () => {
  beforeEach(() => {
    soundController.resetRankCountdown(10);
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

  it("never repeats the exact same reaction twice in a row", () => {
    let prev = soundController.triggerAnswerReaction(true).stickerUrl;
    for (let i = 0; i < 20; i++) {
      const next = soundController.triggerAnswerReaction(true).stickerUrl;
      expect(next).not.toBe(prev);
      prev = next;
    }

    let prevWrong = soundController.triggerAnswerReaction(false).stickerUrl;
    for (let i = 0; i < 20; i++) {
      const nextWrong = soundController.triggerAnswerReaction(false).stickerUrl;
      expect(nextWrong).not.toBe(prevWrong);
      prevWrong = nextWrong;
    }
  });

  it("never repeats the exact same wrong-answer video twice in a row", () => {
    let prev = soundController.triggerWrongAnswerVideo().videoUrl;
    for (let i = 0; i < 20; i++) {
      const next = soundController.triggerWrongAnswerVideo().videoUrl;
      expect(next).not.toBe(prev);
      prev = next;
    }
    soundController.dismissWrongAnswerVideo();
    expect(soundController.getSnapshot().activeWrongVideo).toBeNull();
  });
});
