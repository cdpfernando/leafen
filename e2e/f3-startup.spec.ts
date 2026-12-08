import { spawn } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { SESSION_SECRET } from "./f2-env.ts";
import { R2_ENV } from "./f3-env.ts";

const root = join(import.meta.dirname, "..");

/** `next start` on the e2e build, with exactly `env` besides the system's own. */
function start(env: Record<string, string>, port: number) {
  const base: NodeJS.ProcessEnv = {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: "1",
  };
  for (const name of Object.keys(base))
    if (name.startsWith("R2_") || name === "SESSION_SECRET") delete base[name];
  const child = spawn(
    process.execPath,
    [
      join(root, "node_modules", "next", "dist", "bin", "next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    { cwd: root, env: { ...base, ...env }, stdio: "pipe" },
  );
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  const exited = new Promise<number | null>((resolve) =>
    child.on("exit", resolve),
  );
  return { child, exited, output: () => output };
}

const { R2_ENDPOINT: _endpoint, ...production } = R2_ENV;

test.describe("R2 na partida", () => {
  test("next start sem R2_BUCKET ou com R2_BUCKET vazia não serve e cita a variável", async () => {
    for (const [label, bucket, port] of [
      ["ausente", undefined, 3104],
      ["vazia", "", 3105],
    ] as const) {
      const env: Record<string, string> = { SESSION_SECRET, ...production };
      if (bucket === undefined) delete env.R2_BUCKET;
      else env.R2_BUCKET = bucket;
      const server = start(env, port);
      const code = await Promise.race([
        server.exited,
        new Promise<"timeout">((resolve) =>
          setTimeout(() => resolve("timeout"), 30_000),
        ),
      ]);
      if (code === "timeout") server.child.kill();
      expect(code, label).not.toBe("timeout");
      expect(code, label).not.toBe(0);
      expect(server.output(), label).toContain("R2_BUCKET");
      expect(server.output(), label).not.toContain("R2_ACCOUNT_ID");
      await expect(
        fetch(`http://127.0.0.1:${port}/api/saude`),
        label,
      ).rejects.toThrow();
    }
  });

  test("next start com as quatro variáveis e sem R2_ENDPOINT serve", async () => {
    const port = 3106;
    const server = start({ SESSION_SECRET, ...production }, port);
    try {
      await expect
        .poll(
          async () => {
            try {
              return (await fetch(`http://127.0.0.1:${port}/api/saude`)).status;
            } catch {
              return 0;
            }
          },
          { timeout: 30_000 },
        )
        .toBe(200);
      expect(server.output()).not.toContain("R2_");
    } finally {
      server.child.kill();
      await server.exited;
    }
  });
});
