import { Link, ClientOnly } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowUpRight, BookOpen, Trophy, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import logo from "@/assets/logo.asset.json";
import type { Ranking, SessionView } from "@/lib/quiz-rules";
export function Header({ host = false }: { host?: boolean }) {
  return (
    <header className="event-header">
      <Link to="/" className="club-brand">
        <img src={logo.url} alt="IT Club" />
        <div>
          <div className="display text-lg font-semibold">
            IT CLUB<span className="text-primary"> / </span>QUIZ NIGHT
          </div>
          <div className="eyebrow mt-1">Think fast. Go further.</div>
        </div>
      </Link>
      <nav className="flex items-center gap-2">
        <Button asChild variant="outline" className="hidden sm:inline-flex">
          <Link to="/it-club-questions">
            <BookOpen />
            IT Club Questions
          </Link>
        </Button>
        {host && (
          <Button asChild variant="outline" className="hidden sm:inline-flex">
            <Link to="/event">
              <ArrowUpRight />
              Event screen
            </Link>
          </Button>
        )}
      </nav>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="event-footer">
      <span className="flex flex-wrap items-center gap-x-2">
        <span>Made for curious minds. Powered by IT Club.</span>
        <span className="text-primary">/</span>
        <Link to="/it-club-questions" className="transition-colors hover:text-primary">
          IT Club Questions
        </Link>
      </span>
      <span className="flex items-center gap-2">
        <span className="live-dot" /> UNIVERSITY EDITION <span className="text-primary">/</span>{" "}
        2026
      </span>
    </footer>
  );
}
export function Countdown({ session }: { session: SessionView | null }) {
  return (
    <ClientOnly fallback={<span className="tabular-nums">--:--</span>}>
      <LiveCountdown session={session} />
    </ClientOnly>
  );
}
function LiveCountdown({ session }: { session: SessionView | null }) {
  const [now, setNow] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (session) setOffset(session.serverNow - Date.now());
    setNow(Date.now());
  }, [session?.serverNow]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const secs = session?.endsAt
    ? Math.max(
        0,
        Math.ceil(
          (new Date(session.endsAt).getTime() - (now === null ? session.serverNow : now + offset)) /
            1000,
        ),
      )
    : 900;
  return (
    <span className="tabular-nums">
      {String(Math.floor(secs / 60)).padStart(2, "0")}
      <span className="text-muted-foreground">:</span>
      {String(secs % 60).padStart(2, "0")}
    </span>
  );
}
export function Rankings({ leaders }: { leaders: Ranking[] }) {
  if (!leaders.length)
    return (
      <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
        <Users className="size-8 text-primary/50" />
        <p className="text-sm">The first place is still up for grabs.</p>
        <p className="text-xs">Players appear here once they join.</p>
      </div>
    );
  return (
    <div>
      {leaders.map((p, i) => (
        <div className="ranking-row" key={`${p.rank}-${p.name}`}>
          <div className={i === 0 ? "text-gold font-semibold" : "text-muted-foreground"}>
            {i === 0 ? <Trophy className="size-4" /> : String(i + 1).padStart(2, "0")}
          </div>
          <div className="flex min-w-0 items-center gap-3">
            <span className="rank-avatar">{p.name.slice(0, 2).toUpperCase()}</span>
            <span className="truncate text-sm font-medium">
              {p.name}
              {p.isWinner && <span className="ml-2 text-success">★ Winner</span>}
            </span>
          </div>
          <span className="display text-sm font-semibold">
            {p.score.toLocaleString()}{" "}
            <span className="text-xs font-normal text-muted-foreground">pts</span>
          </span>
        </div>
      ))}
    </div>
  );
}
export function ErrorNote({ message }: { message?: string | null }) {
  return message ? (
    <p
      role="alert"
      className="my-4 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-foreground"
    >
      {message}
    </p>
  ) : null;
}
