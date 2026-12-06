import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// O deploy do Railway só recebe tráfego quando /api/saude responde 200 em até 300 s (AD-023).
function assertHealthcheck(text: string): void {
  const config = JSON.parse(text);
  expect(config.$schema).toBe("https://railway.com/railway.schema.json");
  expect(config.deploy?.healthcheckPath).toBe("/api/saude");
  expect(config.deploy?.healthcheckTimeout).toBe(300);
}

function withDeploy(deploy: Record<string, unknown>): string {
  return JSON.stringify({
    $schema: "https://railway.com/railway.schema.json",
    deploy,
  });
}

describe("railway.json", () => {
  it("sets the healthcheck to /api/saude with 300 s", () => {
    assertHealthcheck(readFileSync("railway.json", "utf8"));
  });

  it("rejects any other path or timeout", () => {
    const wrong = [
      withDeploy({ healthcheckPath: "/api/health", healthcheckTimeout: 300 }),
      withDeploy({ healthcheckPath: "/api/saude/", healthcheckTimeout: 300 }),
      withDeploy({ healthcheckPath: "/api/saude", healthcheckTimeout: 299 }),
      withDeploy({ healthcheckPath: "/api/saude", healthcheckTimeout: "300" }),
      '{"deploy": {"healthcheckPath": "/api/saude",',
    ];
    for (const text of wrong) {
      expect(() => assertHealthcheck(text)).toThrow();
    }
    expect(() =>
      assertHealthcheck(
        withDeploy({ healthcheckPath: "/api/saude", healthcheckTimeout: 300 }),
      ),
    ).not.toThrow();
  });
});
