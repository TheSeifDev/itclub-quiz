import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowRight,
  ArrowLeft,
  Copy,
  Check,
  Clock3,
  Users,
  Layers,
  Trophy,
  Maximize2,
  Play,
  LockKeyhole,
  Eye,
  Shuffle,
  LogOut,
  Square,
  ShieldCheck,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Header, Footer, Countdown, Rankings, ErrorNote } from "./shared";
import { HostTools } from "./host-tools";
import { LeaderboardRevealStage } from "./leaderboard-reveal";
import { lobbyQuery } from "@/lib/quiz-queries";
import { optionLettersFor } from "@/lib/quiz-rules";
import {
  createCompany,
  getHost,
  getHostGlobalLeaderboard,
  getHostSessionLeaderboard,
  hostAction,
  lockHost,
  releaseGlobalLeaderboard,
  releaseSessionLeaderboard,
  renameCompany,
  startSession,
  unlockHost,
} from "@/lib/quiz.functions";
export function Dashboard({ host = false }: { host?: boolean }) {
  const auth = useQuery({
    queryKey: ["host"],
    queryFn: () => getHost(),
    enabled: host,
    retry: false,
  });
  const unlocked = auth.data?.value?.unlocked;
  const lobby = useQuery({
    ...lobbyQuery(),
    enabled: !host || unlocked === true,
  });
  const data = lobby.data;
  const session = data?.value?.session ?? null;
  const companies = data?.value?.companies ?? [];
  const [selected, setSelected] = useState("");
  const [origin, setOrigin] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [revealMode, setRevealMode] = useState<"company" | "global" | null>(null);
  const [releasing, setReleasing] = useState(false);
  const manualCloseRef = useRef(false);
  const lastStatusRef = useRef<{ code: string; status: string } | null>(null);
  const [companyEditMode, setCompanyEditMode] = useState<"rename" | "create" | null>(null);
  const [companyDraft, setCompanyDraft] = useState("");
  const qc = useQueryClient();
  const navigate = useNavigate();
  const unlock = useServerFn(unlockHost),
    start = useServerFn(startSession),
    action = useServerFn(hostAction),
    lock = useServerFn(lockHost),
    renameCo = useServerFn(renameCompany),
    createCo = useServerFn(createCompany),
    fetchSessionLb = useServerFn(getHostSessionLeaderboard),
    fetchGlobalLb = useServerFn(getHostGlobalLeaderboard),
    releaseSessionLb = useServerFn(releaseSessionLeaderboard),
    releaseGlobalLb = useServerFn(releaseGlobalLeaderboard);

  const hostSessionLb = useQuery({
    queryKey: ["host-session-lb", session?.code],
    queryFn: () => fetchSessionLb({ data: { code: session!.code } }),
    enabled: host && unlocked === true && revealMode === "company" && !!session?.code,
    retry: false,
  });

  const hostGlobalLb = useQuery({
    queryKey: ["host-global-lb"],
    queryFn: () => fetchGlobalLb(),
    enabled: host && unlocked === true && revealMode === "global",
    retry: false,
  });

  useEffect(() => {
    manualCloseRef.current = false;
  }, [session?.code]);

  // Present the company board as soon as the round timer expires, using the same
  // reveal stage and rank sounds as the global board.
  useEffect(() => {
    if (!host || unlocked !== true) return;
    if (!session) {
      lastStatusRef.current = null;
      return;
    }
    const previous = lastStatusRef.current;
    lastStatusRef.current = { code: session.code, status: session.status };
    if (
      previous &&
      previous.code === session.code &&
      previous.status === "open" &&
      session.status === "closed" &&
      !manualCloseRef.current &&
      revealMode === null
    ) {
      setRevealMode("company");
    }
  }, [host, unlocked, session, revealMode]);

  useEffect(() => {
    setOrigin(window.location.origin);
    setHydrated(true);
  }, []);

  // Host (admin) selection: broadcast the chosen company so the separate /event
  // screen can show it before a round starts.
  const selectionChannelRef = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (host && typeof window !== "undefined" && "BroadcastChannel" in window) {
      selectionChannelRef.current = new BroadcastChannel("ifikra-admin-selection");
      selectionChannelRef.current.postMessage({ companyId: selected || null });
      try {
        if (selected) window.localStorage.setItem("ifikra-admin-selected-company", selected);
      } catch {
        // storage may be unavailable; the event screen falls back to the live session
      }
    }
    return () => {
      selectionChannelRef.current?.close();
      selectionChannelRef.current = null;
    };
  }, [host, selected]);

  // Event screen: listen for the host's selected company so it can be displayed
  // (with its QR) even before the host starts the round.
  const [eventSelected, setEventSelected] = useState("");
  useEffect(() => {
    if (host || typeof window === "undefined" || !("BroadcastChannel" in window)) return;
    const channel = new BroadcastChannel("ifikra-admin-selection");
    channel.onmessage = (e: MessageEvent<{ companyId?: string | null }>) => {
      setEventSelected(e.data?.companyId ?? "");
    };
    // Also pick up the current selection if the host already chose one.
    try {
      setEventSelected(window.localStorage.getItem("ifikra-admin-selected-company") ?? "");
    } catch {
      // ignore
    }
    return () => channel.close();
  }, [host]);

  const company = companies.find((c) => c.id === (selected || session?.companyId)) ?? companies[0];
  const eventCompany =
    companies.find((c) => c.id === (eventSelected || session?.companyId)) ?? null;
  const currentName = session?.companyName ?? company?.name ?? "Company round";
  const cleanName = currentName.replace(" (sample)", "");
  async function run(fn: () => Promise<{ error: string | null }>) {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      setError(r.error);
      await qc.invalidateQueries();
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function doAction(a: "close" | "reveal" | "next" | "previous" | "leaderboard" | "winner") {
    if (session) await run(() => action({ data: { code: session.code, action: a } }));
  }
  const revealed = session?.status === "revealing" && !session.showLeaderboard;
  const question = session?.questions.find((q) => q.position === session.revealPosition);
  const revealLetters = optionLettersFor(question?.text ?? "");

  if (host && !unlocked) {
    return (
      <div className="event-shell page-enter">
        <Header />
        <main className="mx-auto max-w-md py-12 sm:py-20">
          <form
            className="side-section"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => unlock({ data: { email, password } }));
            }}
          >
            <div className="mb-5 flex items-center gap-3">
              <LockKeyhole className="text-primary" />
              <h1 className="display text-xl">Host access</h1>
            </div>
            <ErrorNote message={error} />
            <label htmlFor="host-email" className="text-sm text-muted-foreground">
              Admin email
            </label>
            <Input
              id="host-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="my-3"
              required
              maxLength={254}
            />
            <label htmlFor="host-password" className="text-sm text-muted-foreground">
              Admin password
            </label>
            <Input
              id="host-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="my-3"
              required
              minLength={16}
              maxLength={256}
            />
            <Button className="w-full" disabled={busy}>
              Unlock console <ArrowRight />
            </Button>
          </form>
        </main>
      </div>
    );
  }

  if (host && lobby.isPending) {
    return (
      <div className="event-shell page-enter">
        <Header host />
        <p className="py-12 text-center text-sm text-muted-foreground">Loading console…</p>
      </div>
    );
  }

  if (host && lobby.isError) {
    return (
      <div className="event-shell page-enter">
        <Header host />
        <main className="mx-auto max-w-md py-12">
          <ErrorNote message="Could not load the host console. Please try again." />
        </main>
      </div>
    );
  }

  if (!host) {
    const eventSession = hydrated ? session : null;
    // Show the live session's company when a round is running; otherwise show the
    // company the host has selected (if any) so the big screen is ready early.
    const displayCompany = eventSession
      ? { id: eventSession.companyId, name: eventSession.companyName }
      : eventCompany;
    const showLiveBoard = eventSession?.status === "open";
    return (
      <main className="event-screen">
        {displayCompany && (
          <h1 className="event-screen-company">{displayCompany.name.replace(" (sample)", "")}</h1>
        )}
        <div className="event-screen-layout">
          <section className="event-screen-board" aria-labelledby="event-leaderboard-title">
            <h2 id="event-leaderboard-title" className="event-screen-title flex items-center gap-3">
              Leaderboard
              {showLiveBoard && (
                <span className="flex items-center gap-1.5 text-xs font-semibold tracking-widest text-success uppercase">
                  <span className="live-dot" /> Live
                </span>
              )}
            </h2>
            <ErrorNote
              message={
                hydrated
                  ? lobby.isError
                    ? "Could not load the leaderboard."
                    : (data?.error ?? null)
                  : null
              }
            />
            {!hydrated || lobby.isPending ? (
              <p className="py-12 text-center text-muted-foreground">Loading leaderboard…</p>
            ) : eventSession?.status === "open" ? (
              <Rankings leaders={eventSession.liveLeaders} />
            ) : eventSession?.globalLeaderboardReleased ? (
              <Rankings leaders={eventSession.globalLeaders} />
            ) : eventSession?.leaderboardReleased ? (
              <Rankings leaders={eventSession.leaders} />
            ) : (
              <div className="flex min-h-48 flex-col items-center justify-center gap-2 text-center text-muted-foreground">
                <Trophy className="size-8 text-primary/50" />
                <p className="text-base font-medium text-foreground">
                  Final rankings are hidden until the host reveals them.
                </p>
              </div>
            )}
          </section>
          {eventSession && origin && (
            <aside className="event-screen-qr">
              <QRCodeSVG
                value={`${origin}/join/${eventSession.code}`}
                size={120}
                title="Scan to join the quiz"
              />
            </aside>
          )}
        </div>
      </main>
    );
  }

  if (host && unlocked === true && revealMode !== null) {
    const isGlobal = revealMode === "global";
    const leaders = isGlobal
      ? (hostGlobalLb.data?.value?.leaders ?? [])
      : (hostSessionLb.data?.value?.leaders ?? []);
    const isReleased = isGlobal
      ? Boolean(hostGlobalLb.data?.value?.globalLeaderboardReleased)
      : Boolean(hostSessionLb.data?.value?.leaderboardReleased);

    return (
      <LeaderboardRevealStage
        title={
          isGlobal ? "Global Championship Top 10" : `${session?.companyName ?? "Company"} Top 10`
        }
        subtitle={isGlobal ? "GLOBAL LEADERBOARD · ALL ROUNDS" : `ROUND ${session?.code ?? ""}`}
        leaders={leaders}
        released={isReleased}
        releasing={releasing}
        onRelease={async () => {
          setReleasing(true);
          try {
            if (isGlobal) {
              await releaseGlobalLb({ data: { released: true } });
            } else if (session?.code) {
              await releaseSessionLb({ data: { code: session.code, released: true } });
            }
            await qc.invalidateQueries();
          } finally {
            setReleasing(false);
          }
        }}
        onExit={() => setRevealMode(null)}
      />
    );
  }

  return (
    <div className="event-shell page-enter">
      <Header host={host} />
      <section className="lobby-heading">
        <div>
          <div className="eyebrow flex items-center gap-2">
            <span className="live-dot" />
            {host ? "HOST CONSOLE" : "THE COMPANY CHALLENGE"}
          </div>
          <h1>
            {host
              ? "Admin dashboard"
              : revealed
                ? "Let’s break it down."
                : session?.showLeaderboard
                  ? "The leaderboard."
                  : "Your knowledge. Your moment."}
          </h1>
          <p className="text-sm text-muted-foreground">One company. One chance to stand out.</p>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="rounded-full border border-border px-3 py-2">
            {session?.status === "open"
              ? "ROUND IN PROGRESS"
              : session?.status === "closed"
                ? "ROUND CLOSED"
                : session?.status === "revealing"
                  ? "ANSWER REVEAL"
                  : "READY WHEN YOU ARE"}
          </span>
          <span className="hidden sm:block">i FIKRA / 2026</span>
        </div>
      </section>
      <ErrorNote message={data?.error || error} />
      {host && unlocked && (
        <div className="mb-6 flex flex-wrap items-end gap-4 border-b border-border pb-6">
          <div className="w-full sm:w-72">
            <label className="mb-2 block text-sm text-muted-foreground" htmlFor="company-picker">
              Company
            </label>
            <Select value={company?.id ?? ""} onValueChange={setSelected} disabled={busy}>
              <SelectTrigger id="company-picker">
                <SelectValue placeholder="Select company" />
              </SelectTrigger>
              <SelectContent>
                {companies.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name.replace(" (sample)", "")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="text-sm text-success pb-2">
            <Check className="mr-2 inline size-4" />
            {company?.questionCount ?? 0} questions ready · 15 minutes
          </div>
          {companyEditMode === null ? (
            <div className="flex flex-wrap gap-2 pb-0.5">
              {company && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setCompanyDraft(company.name.replace(" (sample)", ""));
                    setCompanyEditMode("rename");
                  }}
                >
                  <Pencil className="size-3.5" />
                  Rename
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setCompanyDraft("");
                  setCompanyEditMode("create");
                }}
              >
                <Plus className="size-3.5" />
                New company
              </Button>
            </div>
          ) : (
            <form
              className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
              onSubmit={async (e) => {
                e.preventDefault();
                const trimmed = companyDraft.trim();
                if (!trimmed) {
                  setError("Enter a company name.");
                  return;
                }
                if (companyEditMode === "rename" && company) {
                  await run(() => renameCo({ data: { companyId: company.id, name: trimmed } }));
                  setCompanyEditMode(null);
                } else if (companyEditMode === "create") {
                  setBusy(true);
                  setError(null);
                  try {
                    const res = await createCo({ data: { name: trimmed } });
                    if (res.error) {
                      setError(res.error);
                    } else if (res.value) {
                      setSelected(res.value);
                      setCompanyEditMode(null);
                      await qc.invalidateQueries();
                    }
                  } catch {
                    setError("Unable to create company. Please try again.");
                  } finally {
                    setBusy(false);
                  }
                }
              }}
            >
              <Input
                dir="auto"
                value={companyDraft}
                onChange={(e) => setCompanyDraft(e.target.value)}
                maxLength={60}
                placeholder={companyEditMode === "rename" ? "Company name" : "New company name"}
                className="h-9 w-56"
                autoFocus
              />
              <Button type="submit" size="sm" disabled={busy}>
                <Check className="size-3.5" />
                {companyEditMode === "rename" ? "Save" : "Create"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => setCompanyEditMode(null)}
              >
                <X className="size-3.5" />
              </Button>
            </form>
          )}
        </div>
      )}
      <div className="lobby-grid">
        <section className="join-stage">
          <div className="stage-top">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-md bg-primary/10 display text-lg font-bold text-primary">
                {cleanName.slice(0, 1)}
              </span>
              <div>
                <div className="font-semibold">{cleanName}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {currentName.includes("(sample)") ? "SAMPLE ROUND · " : ""}
                  {company?.questionCount ?? 0} questions · 15 minutes
                </div>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Enter full screen"
              title="Full screen"
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else
                  void document.documentElement
                    .requestFullscreen()
                    .catch(() => setError("Full screen is unavailable in this preview."));
              }}
            >
              <Maximize2 />
            </Button>
          </div>
          {revealed && question ? (
            <div className="p-8 sm:p-10">
              <div className="eyebrow text-primary">
                QUESTION {question.position} / {session?.questions.length ?? 0}
              </div>
              <h2
                dir="auto"
                className="my-6 text-start text-2xl font-semibold whitespace-pre-line sm:text-3xl"
              >
                {question.text}
              </h2>
              <div dir="auto" className="grid gap-3">
                {question.options.map((o, i) => (
                  <div
                    key={o}
                    className={`flex items-center gap-4 rounded-md border p-4 text-start ${i === question.correctIndex ? "border-success bg-success/10 text-success" : "border-border text-muted-foreground"}`}
                  >
                    <span className="option-letter">{revealLetters[i]}</span>
                    {o}
                    {i === question.correctIndex && <Check className="ms-auto size-5" />}
                  </div>
                ))}
              </div>
            </div>
          ) : session?.showLeaderboard ? (
            <div className="p-8">
              <div className="eyebrow text-gold mb-4">TOP 10 · {cleanName}</div>
              <Rankings leaders={session.leaders} />
            </div>
          ) : (
            <div className="join-main">
              <h2 className="display text-2xl font-semibold">
                {session?.status === "open"
                  ? "You’re up. Join the round."
                  : session?.status === "closed"
                    ? "Pencils down. Time’s up."
                    : "The next round is yours."}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {session?.status === "open"
                  ? "Scan the code and bring your A-game."
                  : session?.status === "closed"
                    ? "Stay tuned for the answers and final rankings."
                    : "Take your seat. The host will open the round shortly."}
              </p>
              <div className="qr-wrap">
                {session && origin ? (
                  <QRCodeSVG value={`${origin}/join/${session.code}`} size={164} />
                ) : (
                  <div className="flex h-41 w-41 items-center justify-center">
                    <img src="/favicon.png" className="h-24 w-24" alt="i Fikra round waiting" />
                  </div>
                )}
              </div>
              <div className="eyebrow">
                {session ? "OR ENTER THE JOIN CODE" : "WAITING FOR THE HOST"}
              </div>
              <div className="join-code">
                {(session?.code ?? "------").split("").map((c, i) => (
                  <span key={i} className="code-digit">
                    {c}
                  </span>
                ))}
              </div>
              {session ? (
                <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <span className="max-w-60 truncate">
                    {origin.replace(/^https?:\/\//, "")}/join/{session.code}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Copy join link"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(`${origin}/join/${session.code}`)
                        .then(() => {
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        })
                        .catch(() => setError("Could not copy. Select the join link instead."));
                    }}
                  >
                    {copied ? <Check /> : <Copy />}
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  A new challenge is just around the corner.
                </p>
              )}
              {session?.status === "open" && (
                <Button asChild className="mt-3">
                  <Link to="/join/$code" params={{ code: session.code }}>
                    Join this round <ArrowRight />
                  </Link>
                </Button>
              )}
            </div>
          )}
          <div className="stage-bottom">
            <div>
              <div className="mb-2 flex justify-center gap-2 text-xs text-muted-foreground">
                <Clock3 className="size-3.5" />
                TIME REMAINING
              </div>
              <div className="metric text-primary">
                <Countdown session={session} />
              </div>
            </div>
            <div>
              <div className="mb-2 flex justify-center gap-2 text-xs text-muted-foreground">
                <Users className="size-3.5" />
                PLAYERS JOINED
              </div>
              <div className="metric">
                {session?.playerCount ?? 0}
                <span className="text-xs ml-2 font-normal text-success">ready</span>
              </div>
            </div>
            <div>
              <div className="mb-2 flex justify-center gap-2 text-xs text-muted-foreground">
                <Layers className="size-3.5" />
                QUESTIONS
              </div>
              <div className="metric">
                {company?.questionCount ?? 0}
                <span className="text-xs ml-2 text-muted-foreground font-normal">MCQs</span>
              </div>
            </div>
          </div>
        </section>
        <aside className="flex flex-col gap-5">
          <section className={`side-section ${host && unlocked ? "order-2" : ""}`}>
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold">
                <Trophy className="size-4 text-gold" />
                Live leaderboard
              </h2>
              <span className="flex items-center gap-2 text-xs text-success">
                <span className="live-dot" />
                LIVE
              </span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              A little friendly competition never hurt.
            </p>
            <Rankings
              leaders={session?.status === "open" ? session.liveLeaders : (session?.leaders ?? [])}
            />
            {session && (
              <Button asChild variant="ghost" className="mt-2 w-full text-muted-foreground">
                <Link to="/leaderboard/$code" params={{ code: session.code }}>
                  View all rankings <ArrowRight />
                </Link>
              </Button>
            )}
          </section>
          <section className={`side-section ${host && unlocked ? "order-1" : ""}`}>
            <div className="eyebrow mb-4">
              {host && unlocked ? "ROUND CONTROLS" : "GOT A JOIN CODE?"}
            </div>
            {host && unlocked ? (
              <div className="grid gap-3">
                <Button
                  disabled={busy || !company}
                  onClick={() => {
                    if (
                      session?.status === "open" &&
                      !confirm("A round is running. Close it and start this one instead?")
                    )
                      return;
                    if (company) void run(() => start({ data: { companyId: company.id } }));
                  }}
                >
                  <Play />
                  Start {company?.name.replace(" (sample)", "")} round
                </Button>
                {session?.status === "open" && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      if (confirm("Close this round now? Remaining answers will not be accepted.")) {
                        manualCloseRef.current = true;
                        void doAction("close");
                      }
                    }}
                  >
                    <Square />
                    Close round
                  </Button>
                )}
                {session && session.status !== "open" && (
                  <p className="text-xs text-muted-foreground">
                    You can start any company again at any time; a new code is created.
                  </p>
                )}
                {session?.status === "closed" && (
                  <Button
                    variant="secondary"
                    onClick={() => void doAction("reveal")}
                    disabled={busy}
                  >
                    <Eye />
                    Reveal answers
                  </Button>
                )}
                {session?.status === "closed" && (
                  <Button
                    variant="secondary"
                    onClick={() => setRevealMode("company")}
                    disabled={busy}
                  >
                    <Trophy />
                    Reveal Company Board
                  </Button>
                )}
                {session?.status === "revealing" && (
                  <>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="icon"
                        title="Previous question"
                        aria-label="Previous question"
                        disabled={busy || session.revealPosition === 1}
                        onClick={() => void doAction("previous")}
                      >
                        <ArrowLeft />
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1"
                        disabled={busy || session.revealPosition === session.questions.length}
                        onClick={() => void doAction("next")}
                      >
                        Next answer <ArrowRight />
                      </Button>
                    </div>
                    <Button
                      variant="secondary"
                      onClick={() => setRevealMode("company")}
                      disabled={busy}
                    >
                      <Trophy />
                      Reveal Company Board
                    </Button>
                    <Button onClick={() => void doAction("winner")} disabled={busy}>
                      <Shuffle />
                      Random winner from Top 10
                    </Button>
                  </>
                )}
                <Button variant="outline" onClick={() => setRevealMode("global")} disabled={busy}>
                  <Trophy />
                  Reveal Global Board
                </Button>
                <Button variant="ghost" onClick={() => void run(() => lock())}>
                  <LogOut />
                  Lock console
                </Button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const c = joinCode.trim().toUpperCase();
                  if (!/^[A-Z0-9]{6}$/.test(c)) {
                    setError("Enter a six-character join code.");
                    return;
                  }
                  void navigate({ to: "/join/$code", params: { code: c } });
                }}
              >
                <div className="flex gap-2">
                  <Input
                    aria-label="Join code"
                    placeholder="Enter code"
                    value={joinCode}
                    maxLength={6}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    className="display tracking-widest"
                  />
                  <Button type="submit" size="icon" aria-label="Join with code">
                    <ArrowRight />
                  </Button>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Your name is your ticket. No account needed.
                </p>
              </form>
            )}
          </section>
          <div className="order-3 flex items-center gap-3 px-1 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 text-success" />
            <span>Fair play. Every answer counts once.</span>
          </div>
        </aside>
      </div>
      <section className="rounds-section">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="display text-lg font-semibold">
            The lineup
            <span className="ml-3 text-sm text-muted-foreground font-normal">
              {companies.length} company {companies.length === 1 ? "round" : "rounds"}
            </span>
          </h2>
          <span className="eyebrow">
            {companies.some((c) => c.name.includes("(sample)"))
              ? "SAMPLE EVENT LINEUP"
              : "ONE ROUND. ONE COMPANY."}
          </span>
        </div>
        <div className="round-grid">
          {companies.map((c, i) => (
            <Button
              key={c.id}
              variant="ghost"
              className="round-card"
              data-selected={c.id === (selected || session?.companyId || companies[0]?.id)}
              disabled={!host || !unlocked}
              onClick={() => setSelected(c.id)}
            >
              <div className="flex w-full items-center justify-between">
                <span className="eyebrow">ROUND {String(i + 1).padStart(2, "0")}</span>
                {session?.companyId === c.id && <span className="live-dot" />}
              </div>
              <span className="company-mark mt-3">{c.name.replace(" (sample)", "")}</span>
              <span className="text-xs text-muted-foreground">
                {c.questionCount} questions <span className="mx-1">·</span> 15 min
              </span>
            </Button>
          ))}
        </div>
      </section>
      {host && unlocked && company && (
        <HostTools
          companyId={company.id}
          companyName={company.name.replace(" (sample)", "")}
          questions={(auth.data?.value?.questions ?? []).filter((q) => q.companyId === company.id)}
          sessionCode={session?.code ?? null}
        />
      )}
      <Footer />
    </div>
  );
}
