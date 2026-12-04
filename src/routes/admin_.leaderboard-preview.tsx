import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LockKeyhole } from "lucide-react";
import { getHost } from "@/lib/quiz.functions";
import { pageHead } from "@/lib/quiz-queries";
import { LeaderboardRevealStage } from "@/components/quiz/leaderboard-reveal";
import { Button } from "@/components/ui/button";
import type { Ranking } from "@/lib/quiz-rules";

export const Route = createFileRoute("/admin_/leaderboard-preview")({
  head: () =>
    pageHead(
      "Leaderboard Preview",
      "Preview and tune the GSAP leaderboard reveal animation.",
    ),
  component: LeaderboardPreviewPage,
});

const PREVIEW_LEADERS: Ranking[] = [
  { rank: 1, name: "سيف طارق", score: 9840, finished: true, isWinner: true },
  { rank: 2, name: "Layla Hassan", score: 9510, finished: true },
  { rank: 3, name: "عمر خالد", score: 9230, finished: true },
  { rank: 4, name: "Nour El-Din", score: 8890, finished: true },
  { rank: 5, name: "مريم أحمد", score: 8540, finished: true },
  { rank: 6, name: "Youssef Adel", score: 8120, finished: true },
  { rank: 7, name: "فرح محمود", score: 7780, finished: true },
  { rank: 8, name: "Ziad Mansour", score: 7350, finished: true },
  { rank: 9, name: "حبيبة علي", score: 6910, finished: true },
  { rank: 10, name: "Karim Mostafa", score: 6420, finished: true },
];

function LeaderboardPreviewPage() {
  const auth = useQuery({
    queryKey: ["host"],
    queryFn: () => getHost(),
    retry: false,
  });

  if (auth.isPending) {
    return (
      <div className="event-shell flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Checking host access…</p>
      </div>
    );
  }

  if (!auth.data?.value?.unlocked) {
    return (
      <div className="event-shell flex min-h-screen flex-col items-center justify-center gap-4 text-center">
        <LockKeyhole className="size-10 text-primary" />
        <h1 className="text-2xl font-semibold">Host access required</h1>
        <p className="text-sm text-muted-foreground">
          Unlock the host console to preview the leaderboard animation.
        </p>
        <Button asChild>
          <Link to="/admin">Go to Host Console</Link>
        </Button>
      </div>
    );
  }

  return (
    <LeaderboardRevealStage
      title="Preview Top 10"
      subtitle="ANIMATION SANDBOX · AR + EN"
      leaders={PREVIEW_LEADERS}
    />
  );
}
