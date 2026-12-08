import { type ChildProcess, spawn } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { SESSION_SECRET } from "./f2-env.ts";
import { R2_ENV } from "./f3-env.ts";

const PORT = 3101;
const root = join(import.meta.dirname, "..");

/** The e2e build, served again with no INVITES and a database nobody listens on. */
async function startWithoutInvites(): Promise<ChildProcess> {
  const child = spawn(
    process.execPath,
    [
      join(root, "node_modules", "next", "dist", "bin", "next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(PORT),
    ],
    {
      cwd: root,
      env: {
        ...process.env,
        // since F3, `next start` also needs the R2 variables to serve
        ...R2_ENV,
        INVITES: "",
        SESSION_SECRET,
        // port 9 (discard): any query would fail, so a 404 here proves none ran
        DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:9/postgres",
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: "pipe",
    },
  );
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`http://127.0.0.1:${PORT}/api/saude`);
      return child;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  child.kill();
  throw new Error("next start sem INVITES não subiu");
}

test.describe("sem INVITES", () => {
  test("/signup e /reset-password respondem 404 a GET e POST sem consultar o banco", async ({
    playwright,
  }) => {
    const server = await startWithoutInvites();
    try {
      const request = await playwright.request.newContext({
        baseURL: `http://127.0.0.1:${PORT}`,
      });
      for (const path of ["/signup", "/reset-password"]) {
        expect((await request.get(path)).status(), `GET ${path}`).toBe(404);
        const post = await request.post(path, {
          multipart: {
            email: "ana@example.com",
            code: "K7P2QX9MWT4R",
            password: "senha-da-ana-1",
          },
        });
        expect(post.status(), `POST ${path}`).toBe(404);
      }
      // the same server does query the database elsewhere: a logged-in dashboard request fails
      const control = await request.get("/dashboard", {
        headers: { Cookie: "leafen_session=qualquer" },
        maxRedirects: 0,
      });
      expect(control.status()).toBe(303);
      await request.dispose();
    } finally {
      server.kill();
    }
  });
});
