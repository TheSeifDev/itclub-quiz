import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/quiz/dashboard";
import { lobbyQuery, pageHead } from "@/lib/quiz-queries";
export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(lobbyQuery()),
  head: () =>
    pageHead(
      "The Company Challenge",
      "Join the IT Club university company quiz. Six rounds, ten questions, and your moment to stand out.",
    ),
  component: () => <Dashboard />,
});
