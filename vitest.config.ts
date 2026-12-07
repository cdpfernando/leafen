import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // The f2 tests boot a PGlite and run argon2id (64 MiB per hash) in parallel files;
    // on the 4-vCPU CI runner some take 3-5 s, past the default 5 s.
    testTimeout: 30_000,
  },
});
