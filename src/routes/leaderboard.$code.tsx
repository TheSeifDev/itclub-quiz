import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Trophy, ArrowRight, Lock } from "lucide-react";
import { sessionQuery, pageHead } from "@/lib/quiz-queries";
import { codeSchema } from "@/lib/quiz-rules";
import { Header, Footer, Rankings, Countdown, ErrorNote } from "@/components/quiz/shared";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/leaderboard/$code")({
  beforeLoad: ({ params }) => {
    if (!codeSchema.safeParse(params.code).success) throw notFound();
  },
  loader: ({ context, params }) => context.queryClient.ensureQueryData(sessionQuery(params.code)),
  head: () =>
    pageHead(
      "Live Rankings",
      "Follow the IT Club Top 10 and celebrate the company challenge winners.",
    ),
  component: Leaderboard,
});

function Leaderboard() {
  const { code } = Route.useParams();
  const { data } = useSuspenseQuery(sessionQuery(code));
  const session = data.value;

  return (
    <div className="event-shell">
      <Header />
      <main className="mx-auto max-w-3xl py-12">
        <div className="eyebrow text-primary">
          {session?.companyName ?? "IT CLUB CHALLENGE"} / {code}
        </div>
        <div className="my-5 flex items-center justify-between">
          <h1 className="flex items-center gap-4 text-4xl font-semibold">
            <Trophy className="size-8 text-gold" />
            The Top 10.
          </h1>
          <span className="display text-xl text-primary">
            <Countdown session={session} />
          </span>
        </div>
        <ErrorNote message={data.error} />
        {session ? (
          <>
            <p className="mb-8 text-sm text-muted-foreground">
              {session.playerCount} {session.playerCount === 1 ? "player" : "players"} ·{" "}
              {session.status === "open" ? "The race is still on." : "Round complete."}
            </p>
            <section className="side-section">
              {session.leaderboardReleased ? (
                <Rankings leaders={session.leaders} />
              ) : (
                <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                  <Lock className="size-8 text-primary/60" />
                  <p className="text-base font-medium text-foreground">Look at the big screen!</p>
                  <p className="text-xs">
                    Final rankings will appear here once the host reveals them.
                  </p>
                </div>
              )}
            </section>
            <Button asChild variant="outline" className="mt-8">
              <Link to="/play/$code" params={{ code }}>
                Your progress <ArrowRight />
              </Link>
            </Button>
          </>
        ) : (
          <p className="text-muted-foreground">This round wasn’t found.</p>
        )}
      </main>
      <Footer />
    </div>
  );
}
