import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowRight, UserRound } from "lucide-react";
import { sessionQuery, pageHead } from "@/lib/quiz-queries";
import { getStudentStatus, joinSession } from "@/lib/quiz.functions";
import { codeSchema, nameSchema } from "@/lib/quiz-rules";
import { ErrorNote } from "@/components/quiz/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import logo from "@/assets/logo.asset.json";

export const Route = createFileRoute("/join/$code")({
  beforeLoad: ({ params }) => {
    if (!codeSchema.safeParse(params.code).success) throw notFound();
  },
  loader: ({ context, params }) => context.queryClient.ensureQueryData(sessionQuery(params.code)),
  head: () => pageHead("Join a Round", "Enter your name and join the IT Club company challenge."),
  component: Join,
});

function Join() {
  const { code } = Route.useParams();
  const { data } = useSuspenseQuery(sessionQuery(code));
  const studentQuery = useQuery({
    queryKey: ["student-status"],
    queryFn: () => getStudentStatus(),
    retry: false,
  });
  const knownStudent = studentQuery.data?.value ?? null;
  const session = data.value;
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const join = useServerFn(joinSession);
  const navigate = useNavigate();

  async function submitJoin(studentName?: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await join({
        data: studentName !== undefined ? { code, name: studentName } : { code },
      });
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
  }

  return (
    <div className="event-shell min-h-screen page-enter">
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center py-12">
        <img src={logo.url} alt="IT Club" className="mx-auto mb-8 size-28 object-contain" />
        {data.error ? (
          <ErrorNote message={data.error} />
        ) : !session || session.status !== "open" ? (
          <p className="text-center text-sm text-muted-foreground">This game is not available.</p>
        ) : knownStudent ? (
          <div className="side-section text-center">
            <ErrorNote message={error} />
            <div className="eyebrow text-primary">WELCOME BACK</div>
            <h1 dir="auto" className="mt-2 text-2xl font-semibold">
              {knownStudent.name}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Tap below to jump straight into {session.companyName}.
            </p>
            <Button
              className="mt-6 h-12 w-full"
              disabled={busy}
              onClick={() => void submitJoin()}
            >
              {busy ? "Joining…" : "Join round"}
              <ArrowRight />
            </Button>
          </div>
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
              await submitJoin(parsed.data);
            }}
          >
            <ErrorNote message={error} />
            <label htmlFor="student-name" className="mb-3 flex items-center gap-2 text-sm">
              <UserRound className="size-4 text-primary" />
              Your name
            </label>
            <Input
              id="student-name"
              dir="auto"
              autoComplete="name"
              placeholder="Your name"
              required
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-12 text-base"
              autoFocus
            />
            <Button className="mt-5 h-12 w-full" disabled={busy}>
              {busy ? "Joining…" : "Let’s play"}
              <ArrowRight />
            </Button>
          </form>
        )}
      </main>
    </div>
  );
}
