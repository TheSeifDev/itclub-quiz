import { z } from "zod";
export const SESSION_SECONDS = 15 * 60;
export const MAX_QUESTIONS = 10;
export const OPTION_LETTERS = ["أ", "ب", "ج", "د"] as const;
const LATIN_OPTION_LETTERS = ["A", "B", "C", "D"] as const;
const ARABIC_SCRIPT = /[\u0600-\u06FF]/;
export function isRtlText(text: string): boolean {
  return ARABIC_SCRIPT.test(text);
}
export function optionLettersFor(text: string): readonly string[] {
  return isRtlText(text) ? OPTION_LETTERS : LATIN_OPTION_LETTERS;
}
export const POLL_MS = 5000;
export const HOST_POLL_MS = 3000;
export const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/);
const INVISIBLE_OR_CONTROL =
  /[\u0000-\u001F\u007F\u00AD\u034F\u061C\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

export function normalizeNameKey(name: string): string {
  return name.normalize("NFKC").replace(INVISIBLE_OR_CONTROL, "").trim().toLowerCase();
}

export const nameSchema = z
  .string()
  .transform((s) => s.normalize("NFKC").replace(INVISIBLE_OR_CONTROL, "").trim())
  .refine(
    (s) => !/[<>]/.test(s) && !/(?:javascript:|on\w+\s*=)/i.test(s),
    "Invalid characters in name",
  )
  .refine((s) => s.length === 0 || /[\p{L}\p{N}]/u.test(s), "Name must include a letter or number")
  .pipe(z.string().min(1, "Enter your name").max(24, "Use 24 characters or fewer"));
export const companyNameSchema = z
  .string()
  .transform((s) => s.normalize("NFKC").replace(INVISIBLE_OR_CONTROL, "").trim())
  .refine((s) => !/[<>]/.test(s), "Invalid characters in company name")
  .pipe(z.string().min(1, "Enter company name").max(60, "Use 60 characters or fewer"));

export const answerSchema = z
  .object({
    code: codeSchema,
    questionId: z.string().uuid(),
    choice: z.number().int().min(0).max(3),
  })
  .strict();
export function pointsForAnswer(correct: boolean, elapsedSeconds: number) {
  return correct ? 1000 - Math.min(99, Math.max(0, Math.floor(elapsedSeconds / 10))) : 0;
}
export function canAnswer(status: string, endsAt: number, now: number) {
  return status === "open" && now < endsAt;
}
export type Company = { id: string; name: string; questionCount: number };
export type Question = {
  id: string;
  text: string;
  options: string[];
  position: number;
  correctIndex?: number;
};
export type Ranking = {
  rank: number;
  name: string;
  score: number;
  finished: boolean;
  isWinner?: boolean;
};
export type SessionView = {
  id: string;
  code: string;
  companyId: string;
  companyName: string;
  status: string;
  endsAt: string | null;
  playerCount: number;
  leaderboardReleased: boolean;
  globalLeaderboardReleased: boolean;
  leaders: Ranking[];
  liveLeaders: Ranking[];
  globalLeaders: Ranking[];
  questions: Question[];
  revealPosition: number;
  showLeaderboard: boolean;
  serverNow: number;
};
