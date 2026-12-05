// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { randomBytes } from "node:crypto";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

const baseConfig = defineConfig({
  vite: { resolve: { tsconfigPaths: true } },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});

export default async (env: Parameters<typeof baseConfig>[0]) => {
  if (env.command === "serve") {
    const localEnv = loadEnv(env.mode, process.cwd(), "");
    for (const key of ["DATABASE_URL", "SESSION_SECRET"] as const) {
      if (process.env[key] === undefined && localEnv[key] !== undefined) {
        process.env[key] = localEnv[key];
      }
    }
    if (!process.env["SESSION_SECRET"] || process.env["SESSION_SECRET"].length < 64) {
      process.env["SESSION_SECRET"] = randomBytes(48).toString("base64");
      console.warn("SESSION_SECRET is missing or too short; using a temporary local dev secret.");
    }
  }

  const config = await baseConfig(env);
  if (!config.plugins) return config;

  return {
    ...config,
    plugins: config.plugins.filter(
      (plugin) =>
        !(
          typeof plugin === "object" &&
          plugin !== null &&
          "name" in plugin &&
          plugin.name === "vite-tsconfig-paths"
        ),
    ),
  };
};
