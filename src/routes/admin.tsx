import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/quiz/dashboard";
import { pageHead } from "@/lib/quiz-queries";
export const Route = createFileRoute("/admin")({
  head: () =>
    pageHead(
      "Host Console",
      "Manage i Fikra quiz rounds, reveal answers and celebrate the winners.",
    ),
  component: () => <Dashboard host />,
});
