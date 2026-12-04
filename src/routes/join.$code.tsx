import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowRight, UserRound } from "lucide-react";
import { sessionQuery, pageHead } from "@/lib/quiz-queries";
import { joinSession } from "@/lib/quiz.functions";
import { nameSchema } from "@/lib/quiz-rules";
import { Header, Footer, Countdown, ErrorNote } from "@/components/quiz/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
export const Route = createFileRoute("/join/$code")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(sessionQuery(params.code)),
  head: () => pageHead("Join a Round", "Enter your name and join the IT Club company challenge."),
  component: Join,
});
function Join() {
  const { code } = Route.useParams();
  const { data } = useSuspenseQuery(sessionQuery(code));
  const session = data.value;
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const join = useServerFn(joinSession);
  const navigate = useNavigate();
  return (
    <div className="event-shell">
      <Header />
      <main className="mx-auto max-w-lg py-12 sm:py-20">
        <div className="eyebrow text-primary mb-4">ROUND / {code}</div>
        <h1 className="text-4xl font-semibold">Make a name for yourself.</h1>
        <p className="mt-4 mb-8 text-muted-foreground">
          {session?.companyName ?? "Find your round"}
        </p>
        <ErrorNote message={data.error || error} />
        {!session ? (
          <p className="text-muted-foreground">This join code doesn’t match a round.</p>
        ) : session.status !== "open" ? (
          <p className="text-muted-foreground">
            This round is closed. The results are on the event screen.
          </p>
        ) : (
          <form
            className="side-section"
            onSubmit={async (e) => {
              e.preventDefault();
              const parsed = nameSchema.safeParse(name);
              if (!parsed.success) {
                setError(parsed.error.issues[0]?.message ?? "Enter your name");
                return;
              }
              setBusy(true);
              setError(null);
              try {
                const r = await join({ data: { code, name: parsed.data } });
                if (r.error) {
                  setError(r.error);
                  return;
                }
                localStorage.setItem(`itclub-player-${code}`, String(r.value));
                await navigate({ to: "/play/$code", params: { code } });
              } catch {
                setError("Could not join. Please try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <label htmlFor="student-name" className="mb-3 flex items-center gap-2 text-sm">
              <UserRound className="size-4 text-primary" />
              Your name
            </label>
            <Input
              id="student-name"
              autoComplete="name"
              placeholder="e.g. Alex Morgan"
              required
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-12 text-base"
            />
            <Button className="mt-5 h-12 w-full" disabled={busy}>
              {busy ? "Joining…" : "Let’s play"}
              <ArrowRight />
            </Button>
            <div className="mt-6 flex justify-between text-xs text-muted-foreground">
              <span>10 questions · one answer each</span>
              <span className="text-primary">
                <Countdown session={session} />
              </span>
            </div>
          </form>
        )}
      </main>
      <Footer />
    </div>
  );
}
