import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import playwrightConfig from "../playwright.config.ts";

const root = join(import.meta.dirname, "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

describe("repositório", () => {
  it("o playwright sobe o substituto do R2 e passa R2_ENDPOINT ao app", () => {
    const server = playwrightConfig.webServer as {
      command: string;
      env?: Record<string, string>;
    };
    const env = server.env ?? {};
    // the e2e server is what runs inside pglite-server, and it starts the substitute itself
    expect(server.command).toContain('--run "node scripts/e2e-server.ts ');
    expect(env.E2E_S3_SUBSTITUTE).toBeTruthy();
    const script = readFileSync(join(root, "scripts", "e2e-server.ts"), "utf8");
    expect(script).toContain("startS3Substitute(");
    expect(script).toContain("process.env.E2E_S3_SUBSTITUTE");

    expect(env.R2_ENDPOINT).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    for (const name of [
      "R2_ACCOUNT_ID",
      "R2_ACCESS_KEY_ID",
      "R2_SECRET_ACCESS_KEY",
      "R2_BUCKET",
    ])
      expect(env[name], name).toBeTruthy();
    expect(env.E2E_APP_ORIGIN).toBe(
      (playwrightConfig.use as { baseURL: string }).baseURL,
    );
  });

  it("dependências do door 4", () => {
    for (const name of [
      "@aws-sdk/client-s3",
      "@aws-sdk/s3-request-presigner",
      "sharp",
    ]) {
      expect(pkg.dependencies[name], name).toBeDefined();
      expect(pkg.devDependencies[name], name).toBeUndefined();
    }
    expect(pkg.dependencies.aws4fetch).toBeUndefined();
  });
});
