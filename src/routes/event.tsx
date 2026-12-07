import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/quiz/dashboard";
import { lobbyQuery, pageHead } from "@/lib/quiz-queries";

export const Route = createFileRoute("/event")({
  loader: ({ context }) => context.queryClient.ensureQueryData(lobbyQuery()),
  head: () => pageHead("Event Screen", "Follow the live i Fikra quiz event."),
  component: () => <Dashboard />,
});
