import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/quiz/dashboard";
import { lobbyQuery, pageHead } from "@/lib/quiz-queries";
export const Route = createFileRoute("/admin")({
  loader: ({ context }) => context.queryClient.ensureQueryData(lobbyQuery()),
  head: () =>
    pageHead(
      "Host Console",
      "Manage IT Club quiz rounds, reveal answers and celebrate the winners.",
    ),
  component: () => <Dashboard host />,
});
