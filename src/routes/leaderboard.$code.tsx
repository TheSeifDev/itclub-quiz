import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Trophy, ArrowRight } from "lucide-react";
import { sessionQuery, pageHead } from "@/lib/quiz-queries";
import { Header, Footer, Rankings, Countdown, ErrorNote } from "@/components/quiz/shared";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/leaderboard/$code")({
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
          <h1 className="text-4xl font-semibold flex items-center gap-4">
            <Trophy className="size-8 text-gold" />
            The Top 10.
          </h1>
          <span className="text-primary display text-xl">
            <Countdown session={session} />
          </span>
        </div>
        <ErrorNote message={data.error} />
        {session ? (
          <>
            <p className="text-sm text-muted-foreground mb-8">
              {session.playerCount} players ·{" "}
              {session.status === "open" ? "The race is still on." : "Round complete."}
            </p>
            <section className="side-section">
              <Rankings leaders={session.leaders} winnerId={session.winnerId} />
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
