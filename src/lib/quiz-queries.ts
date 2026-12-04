import { queryOptions } from "@tanstack/react-query";
import { getLobby, getSession, getPlay } from "./quiz.functions";
import { POLL_MS } from "./quiz-rules";
export const lobbyQuery = () =>
  queryOptions({
    queryKey: ["lobby"],
    queryFn: () => getLobby(),
    staleTime: POLL_MS,
    refetchInterval: (q) => (q.state.data?.error ? false : POLL_MS),
    retry: false,
  });
export const sessionQuery = (code: string) =>
  queryOptions({
    queryKey: ["session", code],
    queryFn: () => getSession({ data: { code } }),
    staleTime: POLL_MS,
    refetchInterval: (q) => (q.state.data?.error ? false : POLL_MS),
    retry: false,
  });
export const playQuery = (code: string) =>
  queryOptions({
    queryKey: ["play", code],
    queryFn: () => getPlay({ data: { code } }),
    refetchInterval: (q) => (q.state.data?.error ? false : POLL_MS),
    retry: false,
  });
export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} · IT Club Quiz Night` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} · IT Club Quiz Night` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
