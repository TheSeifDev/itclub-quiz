import { createFileRoute } from "@tanstack/react-router";
import logo from "@/assets/logo.asset.json";
import { pageHead } from "@/lib/quiz-queries";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "A Game Is Coming",
      "A game is starting soon. Scan the event QR code to join.",
    ),
  component: PublicNotice,
});

function PublicNotice() {
  return (
    <div className="event-shell min-h-screen page-enter">
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center">
        <img src={logo.url} alt="IT Club" className="mb-8 size-28 object-contain" />
        <h1 className="display text-center text-2xl font-semibold">A game is starting soon.</h1>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          Scan the event QR code to enter your name and join.
        </p>
      </main>
    </div>
  );
}
