import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test.describe("GET /api/saude", () => {
  test("responde 200 com exatamente {status: ok} em JSON", async ({
    request,
  }) => {
    const response = await request.get("/api/saude");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^application\/json/);
    expect(await response.json()).toStrictEqual({ status: "ok" });
  });

  test("ignora a query e não pede autenticação", async ({ playwright }) => {
    const anonymous = await playwright.request.newContext({
      baseURL: "http://127.0.0.1:3100",
      storageState: { cookies: [], origins: [] },
    });
    const response = await anonymous.get("/api/saude?x=1");
    expect(response.status()).toBe(200);
    expect(await response.json()).toStrictEqual({ status: "ok" });
    await anonymous.dispose();
  });

  test("manda Cache-Control com no-store", async ({ request }) => {
    const response = await request.get("/api/saude");
    expect(response.headers()["cache-control"]).toContain("no-store");
  });

  test("não é pré-renderizada no build", () => {
    const manifest = JSON.parse(
      readFileSync(".next/prerender-manifest.json", "utf8"),
    ) as { routes: Record<string, unknown> };
    expect(Object.keys(manifest.routes).length).toBeGreaterThan(0);
    expect(Object.keys(manifest.routes)).not.toContain("/api/saude");
  });

  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    test(`responde 405 a ${method}`, async ({ request }) => {
      const response = await request.fetch("/api/saude", {
        method,
        data: {},
      });
      expect(response.status()).toBe(405);
    });
  }

  test("responde HEAD com 200 sem corpo", async ({ request }) => {
    const response = await request.head("/api/saude");
    expect(response.status()).toBe(200);
    expect((await response.body()).length).toBe(0);
  });
});
