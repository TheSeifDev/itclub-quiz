import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Pencil, Trash2, UserX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorNote } from "./shared";
import {
  getHostPlayers,
  releaseStudentName,
  removePlayer,
  updateQuestion,
} from "@/lib/quiz.functions";
import { HOST_POLL_MS, optionLettersFor } from "@/lib/quiz-rules";

type HostQuestion = {
  id: string;
  text: string;
  options: string[];
  position: number;
  correctIndex: number;
};

export function HostTools(props: {
  companyId: string;
  companyName: string;
  questions: HostQuestion[];
  sessionCode: string | null;
}) {
  const [tab, setTab] = useState<"questions" | "players">("questions");
  return (
    <section className="my-8 border-t border-border pt-8">
      <div className="mb-5 flex gap-2">
        <Button
          variant={tab === "questions" ? "default" : "outline"}
          onClick={() => setTab("questions")}
        >
          Questions · {props.companyName}
        </Button>
        <Button
          variant={tab === "players" ? "default" : "outline"}
          onClick={() => setTab("players")}
        >
          Manage leaderboard
        </Button>
      </div>
      {tab === "questions" ? (
        <div>
          {props.questions.map((q) => (
            <QuestionRow key={q.id} q={q} />
          ))}
        </div>
      ) : (
        <Players code={props.sessionCode} total={props.questions.length} />
      )}
    </section>
  );
}

function QuestionRow({ q }: { q: HostQuestion }) {
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState(q.text);
  const [options, setOptions] = useState(q.options);
  const [correct, setCorrect] = useState(q.correctIndex);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const letters = optionLettersFor(q.text);
  const save = useServerFn(updateQuestion);
  const qc = useQueryClient();
  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const r = await save({ data: { id: q.id, text, options, correctIndex: correct } });
      if (r.error) setError(r.error);
      else {
        setEdit(false);
        await qc.invalidateQueries({ queryKey: ["host"] });
      }
    } catch {
      setError("Fill in the question and all four answers.");
    } finally {
      setBusy(false);
    }
  }
  if (!edit)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-border py-4">
        <div className="min-w-0">
          <div dir="auto" className="text-sm font-medium text-start whitespace-pre-line">
            <span className="me-3 text-primary">{String(q.position).padStart(2, "0")}</span>
            {q.text}
          </div>
          <div dir="auto" className="mt-2 grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
            {q.options.map((o, i) => (
              <p key={i} className={i === q.correctIndex ? "text-success" : ""}>
                {letters[i]}. {o} {i === q.correctIndex && <Check className="inline size-3.5" />}
              </p>
            ))}
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Edit question"
          onClick={() => setEdit(true)}
        >
          <Pencil />
        </Button>
      </div>
    );
  return (
    <div className="grid gap-3 border-b border-border py-4">
      <ErrorNote message={error} />
      <Input
        dir="auto"
        value={text}
        maxLength={500}
        onChange={(e) => setText(e.target.value)}
        aria-label="Question"
      />
      {options.map((o, i) => (
        <label key={i} dir="auto" className="flex items-center gap-3 text-sm">
          <input
            type="radio"
            name={`correct-${q.id}`}
            checked={correct === i}
            onChange={() => setCorrect(i)}
            aria-label={`Answer ${letters[i]} is correct`}
          />
          <span className="w-4 text-primary">{letters[i]}</span>
          <Input
            dir="auto"
            value={o}
            maxLength={200}
            onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))}
          />
        </label>
      ))}
      <p className="text-xs text-muted-foreground">Select the circle next to the correct answer.</p>
      <div className="flex gap-2">
        <Button disabled={busy} onClick={() => void submit()}>
          <Check /> Save
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setEdit(false);
            setText(q.text);
            setOptions(q.options);
            setCorrect(q.correctIndex);
          }}
        >
          <X /> Cancel
        </Button>
      </div>
    </div>
  );
}

function Players({ code, total }: { code: string | null; total: number }) {
  const list = useServerFn(getHostPlayers);
  const remove = useServerFn(removePlayer);
  const releaseName = useServerFn(releaseStudentName);
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const players = useQuery({
    queryKey: ["host-players", code],
    queryFn: () => list({ data: { code: code! } }),
    enabled: !!code,
    refetchInterval: (q) => (q.state.data?.error ? false : HOST_POLL_MS),
    retry: false,
  });
  if (!code)
    return <p className="text-sm text-muted-foreground">Start a round to see its players.</p>;
  const rows = players.data?.value ?? [];
  return (
    <div>
      <ErrorNote message={players.data?.error || error} />
      <p className="mb-3 text-sm text-muted-foreground">
        Round {code} · {rows.length} {rows.length === 1 ? "player" : "players"}
      </p>
      {rows.map((p, i) => (
        <div
          key={p.id}
          className="grid grid-cols-[2rem_minmax(0,1fr)_auto_auto_auto] items-center gap-2 border-b border-border py-3 text-sm"
        >
          <span className="text-muted-foreground">{i + 1}</span>
          <span dir="auto" className="truncate font-medium">
            {p.name}
          </span>
          <span className="text-muted-foreground">
            {p.score} pts · {p.answered}/{total}
          </span>
          <Button
            variant="ghost"
            size="icon"
            title={`Kick ${p.name} from this round`}
            aria-label={`Remove ${p.name}`}
            onClick={async () => {
              if (
                !confirm(
                  `Remove ${p.name} from this round's leaderboard? Their answers are deleted.`,
                )
              )
                return;
              setError(null);
              try {
                const r = await remove({ data: { playerId: p.id } });
                setError(r.error);
              } catch {
                setError("Unable to remove this player. Please try again.");
              }
              await qc.invalidateQueries();
            }}
          >
            <Trash2 className="text-destructive" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title={`Release ${p.name}'s name across the whole event`}
            aria-label={`Release name ${p.name}`}
            onClick={async () => {
              if (
                !confirm(
                  `Release ${p.name}'s name across the whole event? All their rounds and scores will be deleted so they can re-register.`,
                )
              )
                return;
              setError(null);
              try {
                const r = await releaseName({ data: { studentId: p.studentId } });
                setError(r.error);
              } catch {
                setError("Unable to release this name. Please try again.");
              }
              await qc.invalidateQueries();
            }}
          >
            <UserX className="text-amber-400" />
          </Button>
        </div>
      ))}
      {!rows.length && !players.isLoading && (
        <p className="text-sm text-muted-foreground">No players yet.</p>
      )}
    </div>
  );
}
