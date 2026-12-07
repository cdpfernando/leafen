import { spawn } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const root = join(import.meta.dirname, "..");

function start(secret: string | undefined, port: number) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: "1",
  };
  delete env.SESSION_SECRET;
  if (secret !== undefined) env.SESSION_SECRET = secret;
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
    { cwd: root, env, stdio: "pipe" },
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

test.describe("SESSION_SECRET", () => {
  test("next start sem SESSION_SECRET ou com menos de 32 caracteres não serve e cita a variável", async () => {
    for (const [label, secret, port] of [
      ["ausente", undefined, 3102],
      ["31 caracteres", "x".repeat(31), 3103],
    ] as const) {
      const server = start(secret, port);
      const code = await Promise.race([
        server.exited,
        new Promise<"timeout">((resolve) =>
          setTimeout(() => resolve("timeout"), 30_000),
        ),
      ]);
      if (code === "timeout") server.child.kill();
      expect(code, label).not.toBe("timeout");
      expect(code, label).not.toBe(0);
      expect(server.output(), label).toContain("SESSION_SECRET");
      await expect(
        fetch(`http://127.0.0.1:${port}/login`),
        label,
      ).rejects.toThrow();
    }
  });
});
