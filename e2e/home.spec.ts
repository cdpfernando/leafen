import { expect, test } from "@playwright/test";

test.describe("página inicial", () => {
  test("responde 200 com lang pt-BR", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  });

  test("tem um só h1 leafen e a linha da galeria", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText("leafen");
    await expect(
      page.getByText("Galeria de seleção e entrega de fotos", { exact: true }),
    ).toBeVisible();
  });

  test("não tem img nem a", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("img")).toHaveCount(0);
    await expect(page.locator("a")).toHaveCount(0);
  });

  test("não rola na horizontal a 360 px", async ({ page }) => {
    await page.goto("/");
    const widths = await page.evaluate(() => ({
      viewport: window.innerWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    expect(widths.viewport).toBe(360);
    expect(widths.scroll).toBeLessThanOrEqual(360);
  });

  test("roda no Chromium a 360 px contra o servidor de produção", async ({
    page,
    browserName,
  }) => {
    expect(browserName).toBe("chromium");
    expect(page.viewportSize()?.width).toBe(360);
    await page.goto("/");
    await expect(page.locator("h1")).toHaveText("leafen");
    // `next dev` injects its dev overlay as <nextjs-portal>; `next start` never does.
    await expect(page.locator("nextjs-portal")).toHaveCount(0);
  });
});
