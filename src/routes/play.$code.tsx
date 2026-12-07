import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Loader2, Trophy, X } from "lucide-react";
import { playQuery, pageHead } from "@/lib/quiz-queries";
import { codeSchema, isRtlText, optionLettersFor } from "@/lib/quiz-rules";
import { submitAnswer } from "@/lib/quiz.functions";
import { Header, Footer, Countdown, ErrorNote } from "@/components/quiz/shared";
import { AnswerVideoModal, SoundCornerToggle } from "@/components/quiz/sound-controls";
import { soundController } from "@/lib/soundController";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/play/$code")({
  beforeLoad: ({ params }) => {
    if (!codeSchema.safeParse(params.code).success) throw notFound();
  },
  head: () =>
    pageHead("Play the Challenge", "Answer your i Fikra quiz at your own pace and see your score."),
  component: Play,
});

type FeedbackState =
  | { questionId: string; choice: number; status: "checking" }
  | { questionId: string; choice: number; status: "correct"; points: number }
  | { questionId: string; choice: number; status: "wrong" };

function Play() {
  const { code } = Route.useParams();
  const { data, isPending } = useQuery(playQuery(code));
  const game = data?.value;
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submit = useServerFn(submitAnswer);
  const qc = useQueryClient();
  const hasAdvancedRef = useRef(false);

  useEffect(() => {
    return () => {
      soundController.dismissAnswerVideo();
    };
  }, []);

  function goToNextQuestion() {
    if (hasAdvancedRef.current) return;
    hasAdvancedRef.current = true;
    void qc.invalidateQueries({ queryKey: ["play", code] }).finally(() => {
      setFeedback(null);
    });
  }

  const currentQuestion = game?.questions.find((q) => q.choice === null);
  const activeQuestion =
    feedback && game
      ? (game.questions.find((q) => q.id === feedback.questionId) ?? currentQuestion)
      : currentQuestion;
  const finished = game && !feedback && (!currentQuestion || game.session.status !== "open");
  const locked = feedback !== null;
  const optionLetters = optionLettersFor(activeQuestion?.text ?? "");
  const rtl = isRtlText(activeQuestion?.text ?? "");

  async function handleTap(questionId: string, optionIndex: number) {
    if (locked) return;
    hasAdvancedRef.current = false;
    soundController.preloadAudio();
    setError(null);
    setFeedback({ questionId, choice: optionIndex, status: "checking" });
    try {
      const result = await submit({ data: { code, questionId, choice: optionIndex } });
      if (result.error || !result.value) {
        setError(result.error ?? "Could not submit answer.");
        setFeedback(null);
        await qc.invalidateQueries({ queryKey: ["play", code] });
        return;
      }

      if (result.value.isCorrect) {
        soundController.triggerCorrectAnswerVideo();
        setFeedback({
          questionId,
          choice: optionIndex,
          status: "correct",
          points: result.value.points,
        });
      } else {
        setFeedback({ questionId, choice: optionIndex, status: "wrong" });
        soundController.triggerWrongAnswerVideo();
      }
    } catch {
      setError("Could not submit. Refresh to check your answer before trying again.");
      setFeedback(null);
    }
  }

  return (
    <div className="event-shell">
      <Header />
      <main className="mx-auto max-w-3xl py-10 sm:py-16">
        <ErrorNote message={data?.error || error} />
        {isPending ? (
          <p>Loading your round…</p>
        ) : !game ? (
          <Button asChild>
            <Link to="/join/$code" params={{ code }}>
              Join this round <ArrowRight />
            </Link>
          </Button>
        ) : finished ? (
          <div className="text-center">
            <Trophy className="mx-auto mb-6 size-14 text-gold" />
            <div className="eyebrow text-success">
              {currentQuestion ? "ROUND CLOSED" : "CHALLENGE COMPLETE"}
            </div>
            <h1 dir="auto" className="my-4 text-4xl font-semibold">
              Nice work, {game.player.name}.
            </h1>
            <div className="flex justify-center gap-12 py-8">
              <div>
                <p className="metric text-primary">{game.player.score.toLocaleString()}</p>
                <p className="mt-2 text-sm text-muted-foreground">Total points</p>
              </div>
              {game.session.leaderboardReleased && game.player.rank !== null && (
                <div>
                  <p className="metric">#{game.player.rank}</p>
                  <p className="mt-2 text-sm text-muted-foreground">Final rank</p>
                </div>
              )}
            </div>
            {game.session.leaderboardReleased ? (
              <Button asChild>
                <Link to="/leaderboard/$code" params={{ code }}>
                  View leaderboard <ArrowRight />
                </Link>
              </Button>
            ) : (
              <p className="text-base font-medium text-primary">Look at the big screen!</p>
            )}
          </div>
        ) : activeQuestion ? (
          <>
            <div className="flex items-center justify-between">
              <span className="eyebrow text-primary">{game.session.companyName}</span>
              <span className="display text-xl text-primary">
                <Countdown session={game.session} />
              </span>
            </div>
            <div className="my-6 h-1 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full bg-primary"
                style={{ width: `${(activeQuestion.position / game.questions.length) * 100}%` }}
              />
            </div>
            <p className="text-sm text-muted-foreground">
              Question {activeQuestion.position} / {game.questions.length}
            </p>
            <h1
              dir={rtl ? "rtl" : "auto"}
              className="mt-5 mb-8 text-start text-3xl leading-tight font-semibold whitespace-pre-line sm:text-4xl"
            >
              {activeQuestion.text}
            </h1>
            <div dir={rtl ? "rtl" : "auto"} className="grid gap-3 sm:grid-cols-2">
              {activeQuestion.options.map((o, i) => {
                const isSelected = feedback?.choice === i;
                const isChecking = isSelected && feedback?.status === "checking";
                const isCorrect = isSelected && feedback?.status === "correct";
                const isWrong = isSelected && feedback?.status === "wrong";

                return (
                  <div key={o} className="relative">
                    {isCorrect && (
                      <span className="float-points pointer-events-none absolute -top-3 start-4 z-10 rounded-full bg-[#7ED321] px-2.5 py-0.5 text-xs font-bold text-[#09131f] shadow-lg">
                        +{feedback.points}
                      </span>
                    )}
                    <Button
                      variant="outline"
                      dir={rtl ? "rtl" : "auto"}
                      className={[
                        "quiz-option w-full transition-colors",
                        isChecking ? "border-primary/80 bg-primary/15 text-foreground" : "",
                        isCorrect
                          ? "border-[#7ED321] bg-[#7ED321]/20 text-foreground hover:bg-[#7ED321]/20"
                          : "",
                        isWrong
                          ? "shake-wrong border-destructive bg-destructive/20 text-foreground hover:bg-destructive/20"
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => void handleTap(activeQuestion.id, i)}
                      disabled={locked}
                    >
                      <span className="option-letter">{optionLetters[i]}</span>
                      <span className="flex-1 text-start">{o}</span>
                      {isChecking && (
                        <Loader2 className="ms-auto size-4 animate-spin text-primary" />
                      )}
                      {isCorrect && <Check className="ms-auto size-5 text-[#7ED321]" />}
                      {isWrong && <X className="ms-auto size-5 text-destructive" />}
                    </Button>
                  </div>
                );
              })}
            </div>
            <div className="mt-8 flex items-center justify-between gap-4">
              <span dir="auto" className="text-xs text-muted-foreground">
                {game.player.name} <span className="mx-2 text-primary">/</span>{" "}
                {game.player.score.toLocaleString()} pts
              </span>
              <span className="text-xs text-muted-foreground">
                {feedback?.status === "checking"
                  ? "Checking answer…"
                  : feedback
                    ? "Next question…"
                    : "Tap an option to answer"}
              </span>
            </div>
          </>
        ) : null}
      </main>
      <Footer />
      <AnswerVideoModal onDone={goToNextQuestion} />
      <SoundCornerToggle />
    </div>
  );
}
