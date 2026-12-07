import { defineConfig } from "@playwright/test";
import { APP_PORT, DB_PORT, INVITES, SESSION_SECRET } from "./e2e/f2-env.ts";

const port = APP_PORT;

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? "list" : "line",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
  },
  projects: [
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        viewport: { width: 360, height: 800 },
      },
    },
  ],
  webServer: {
    // PGlite by socket (door 8): migrated with `pnpm db:migrate`, then the production server.
    command: `pnpm exec pglite-server --port=${DB_PORT} --max-connections=40 --include-database-url --run "node scripts/e2e-server.ts pnpm db:migrate && pnpm exec next build && pnpm exec next start --hostname 127.0.0.1 --port ${port}"`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: { SESSION_SECRET, INVITES, NEXT_TELEMETRY_DISABLED: "1" },
  },
});
