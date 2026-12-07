import { queryOptions } from "@tanstack/react-query";
import { getLobby, getSession, getPlay } from "./quiz.functions";
import { HOST_POLL_MS, POLL_MS } from "./quiz-rules";
export const lobbyQuery = () =>
  queryOptions({
    queryKey: ["lobby"],
    queryFn: () => getLobby(),
    staleTime: HOST_POLL_MS,
    refetchInterval: (q) => (q.state.data?.error ? false : HOST_POLL_MS),
    retry: false,
  });
export const sessionQuery = (code: string) =>
  queryOptions({
    queryKey: ["session", code],
    queryFn: () => getSession({ data: { code } }),
    staleTime: HOST_POLL_MS,
    refetchInterval: (q) => (q.state.data?.error ? false : HOST_POLL_MS),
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
      { title: `${title} · i Fikra Quiz Night` },
      { name: "description", content: description },
      { property: "og:site_name", content: "i Fikra · Quiz Night" },
      { property: "og:title", content: `${title} · i Fikra Quiz Night` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/og-image.png" },
      { property: "og:image:type", content: "image/png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "i Fikra Quiz Night" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "/og-image.png" },
    ],
  };
}
