import { z } from "zod";
export const SESSION_SECONDS = 15 * 60;
export const QUESTION_COUNT = 10;
export const POLL_MS = 4000;
export const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/);
export const nameSchema = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\u0000-\u001F\u007F]/g, ""))
  .refine(
    (s) => !/[<>]/.test(s) && !/(?:javascript:|on\w+\s*=)/i.test(s),
    "Invalid characters in name",
  )
  .pipe(z.string().min(1, "Enter your name").max(24, "Use 24 characters or fewer"));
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
  leaders: Ranking[];
  questions: Question[];
  revealPosition: number;
  showLeaderboard: boolean;
  serverNow: number;
};
