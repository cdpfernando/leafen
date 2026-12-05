import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // AGENTS.md is written by hand; `next dev` would append its own blocks to it.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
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

export default nextConfig;
