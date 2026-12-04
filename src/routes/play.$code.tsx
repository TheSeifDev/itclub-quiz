import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowRight, Check, Trophy } from "lucide-react";
import { playQuery, pageHead } from "@/lib/quiz-queries";
import { submitAnswer } from "@/lib/quiz.functions";
import { Header, Footer, Countdown, ErrorNote } from "@/components/quiz/shared";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/play/$code")({
  head: () =>
    pageHead(
      "Play the Challenge",
      "Answer your IT Club quiz at your own pace and see your ranking.",
    ),
  component: Play,
});
function Play() {
  const { code } = Route.useParams();
  const { data, isPending } = useQuery(playQuery(code));
  const game = data?.value;
  const [choice, setChoice] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = useServerFn(submitAnswer);
  const qc = useQueryClient();
  const q = game?.questions.find((q) => q.choice === null);
  const finished = game && (!q || game.session.status !== "open");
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
            <Trophy className="mx-auto size-14 text-gold mb-6" />
            <div className="eyebrow text-success">{q ? "ROUND CLOSED" : "CHALLENGE COMPLETE"}</div>
            <h1 className="my-4 text-4xl font-semibold">Nice work, {game.player.name}.</h1>
            <div className="flex justify-center gap-12 py-8">
              <div>
                <p className="metric text-primary">{game.player.score.toLocaleString()}</p>
                <p className="text-sm text-muted-foreground mt-2">Points</p>
              </div>
              <div>
                <p className="metric">#{game.player.rank}</p>
                <p className="text-sm text-muted-foreground mt-2">Current rank</p>
              </div>
            </div>
            <Button asChild>
              <Link to="/leaderboard/$code" params={{ code }}>
                View leaderboard <ArrowRight />
              </Link>
            </Button>
          </div>
        ) : q ? (
          <>
            <div className="flex justify-between items-center">
              <span className="eyebrow text-primary">{game.session.companyName}</span>
              <span className="display text-xl text-primary">
                <Countdown session={game.session} />
              </span>
            </div>
            <div className="my-6 h-1 overflow-hidden rounded-full bg-secondary">
              <div className={`h-full bg-primary progress-${q.position}`} />
            </div>
            <p className="text-sm text-muted-foreground">Question {q.position} / 10</p>
            <h1 className="mt-5 mb-8 text-3xl sm:text-4xl leading-tight font-semibold">{q.text}</h1>
            <div className="grid gap-3 sm:grid-cols-2">
              {q.options.map((o, i) => (
                <Button
                  key={o}
                  variant={choice === i ? "default" : "outline"}
                  className="quiz-option"
                  onClick={() => setChoice(i)}
                  disabled={busy}
                >
                  <span className="option-letter">{"ABCD"[i]}</span>
                  {o}
                  {choice === i && <Check className="ml-auto" />}
                </Button>
              ))}
            </div>
            <div className="mt-8 flex items-center justify-between gap-4">
              <span className="text-xs text-muted-foreground">
                {game.player.name} <span className="text-primary mx-2">/</span>{" "}
                {game.player.score.toLocaleString()} pts
              </span>
              <Button
                disabled={choice === null || busy}
                onClick={async () => {
                  if (choice === null) return;
                  setBusy(true);
                  setError(null);
                  try {
                    const result = await submit({ data: { code, questionId: q.id, choice } });
                    if (result.error) {
                      setError(result.error);
                      await qc.invalidateQueries({ queryKey: ["play", code] });
                      return;
                    }
                    setChoice(null);
                    await qc.invalidateQueries({ queryKey: ["play", code] });
                  } catch {
                    setError("Could not submit. Refresh to check your answer before trying again.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Submitting…" : "Submit answer"}
                <ArrowRight />
              </Button>
            </div>
          </>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}
