import type { NextConfig } from "next";
import { PHASE_PRODUCTION_SERVER } from "next/constants";
import { sessionSecretProblem } from "./lib/session-secret.ts";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // AGENTS.md is written by hand; `next dev` would append its own blocks to it.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    serverActions: {
      // A logo of 2 MiB plus the multipart overhead; past it the page refuses it before sending.
      bodySizeLimit: "3mb",
    },
  },
  // Types are the `tsc` gate's job; `next build` checking them again would fail `playwright` too.
  typescript: {
    ignoreBuildErrors: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  // Sessions are sealed with SESSION_SECRET: without a usable one, `next start` serves nothing (AC 28).
  if (phase === PHASE_PRODUCTION_SERVER) {
    const problem = sessionSecretProblem(process.env.SESSION_SECRET);
    if (problem) {
      console.error(problem);
      process.exit(1);
    }
  }
  return nextConfig;
}
