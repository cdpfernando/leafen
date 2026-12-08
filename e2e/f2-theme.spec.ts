import { expect, type Page, test } from "@playwright/test";
import { BASE_URL, createAccount, logInAs, pngOfSize } from "./f2-helpers.ts";

async function noHorizontalScroll(page: Page, where: string) {
  const widths = await page.evaluate(() => ({
    viewport: window.innerWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(widths.viewport, where).toBe(360);
  expect(widths.scroll, where).toBeLessThanOrEqual(360);
}

/** Every text of the 1280 px capture is on the page and on screen, at 360 px. */
async function showsAll(page: Page, where: string, texts: string[]) {
  for (const text of texts) {
    const node = page.getByText(text, { exact: true }).first();
    await expect(node, `${where}: ${text}`).toBeVisible();
    const box = await node.boundingBox();
    expect(
      box && box.x >= 0 && box.x + box.width <= 360.5,
      `${where}: ${text} inside 360 px`,
    ).toBe(true);
  }
}

test.describe("tema", () => {
  test("títulos em Cormorant Garamond e texto em Inter, sem pedir fonte a outro host", async ({
    page,
    context,
  }) => {
    const hosts = new Set<string>();
    page.on("request", (request) => hosts.add(new URL(request.url()).host));
    const account = await createAccount("tema");
    for (const [path, login] of [
      ["/login", false],
      ["/dashboard/brand", true],
    ] as const) {
      if (login) await logInAs(context, account);
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const heading = await page
        .getByRole("heading", { level: 1 })
        .evaluate((el) => getComputedStyle(el).fontFamily);
      const body = await page
        .locator("p, label span, span")
        .filter({ hasText: /\S/ })
        .last()
        .evaluate((el) => getComputedStyle(el).fontFamily);
      expect(heading, path).toMatch(/^['"]?Cormorant Garamond/);
      expect(body, path).toMatch(/^['"]?Inter/);
      expect(
        await page.evaluate(() =>
          document.fonts.check('600 36px "Cormorant Garamond"'),
        ),
        path,
      ).toBe(true);
      expect(
        await page.evaluate(() => document.fonts.check('400 14px "Inter"')),
        path,
      ).toBe(true);
    }
    expect([...hosts]).toEqual([new URL(BASE_URL).host]);
  });
});

test.describe("360 px", () => {
  test("entrar, cadastro e redefinir cabem sem rolar na horizontal", async ({
    page,
  }) => {
    await page.goto("/login");
    await noHorizontalScroll(page, "/login");
    await showsAll(page, "/login", [
      "Entrar no estúdio",
      "E-mail profissional",
      "Senha",
      "Esqueci minha senha",
      "Acessar estúdio",
      "Criar conta de estúdio",
      "© 2026 Leafen",
    ]);

    await page.goto("/signup");
    await noHorizontalScroll(page, "/signup");
    await showsAll(page, "/signup", [
      "Criar conta de estúdio",
      "Nome comercial",
      "E-mail profissional",
      "Código de convite",
      "Senha",
      "Pelo menos 10 caracteres.",
      "Criar estúdio",
      "Já tem conta?",
      "Entrar",
    ]);
    // one column, the form under the band, and no photo on sign-up
    const band = await page.locator("main > section").first().boundingBox();
    const form = await page.locator("form").boundingBox();
    expect(band && form && form.y >= band.y + band.height).toBe(true);

    await page.goto("/reset-password");
    await page.getByLabel("E-mail profissional").fill("ninguem@example.com");
    await page.getByLabel("Código de convite").fill("CODIGOERRADO");
    await page.getByLabel("Nova senha", { exact: true }).fill("senha-nova-123");
    await page.getByRole("button", { name: "Redefinir senha" }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
    await noHorizontalScroll(page, "/reset-password");
    await showsAll(page, "/reset-password", [
      "Redefinir senha",
      "E-mail ou código de convite inválido.",
      "E-mail profissional",
      "Código de convite",
      "Nova senha",
      "Pelo menos 10 caracteres.",
      "Voltar para entrar",
    ]);
  });

  test("marca nos três estados e trocar a senha cabem sem rolar na horizontal", async ({
    page,
    context,
  }) => {
    const account = await createAccount("estreita", {
      businessName: "Estúdio de Nome Comprido Demais",
    });
    await logInAs(context, account);
    const header = [
      "Leafen",
      "Marca",
      "Senha",
      "Sair",
      "Estúdio de Nome Comprido Demais",
    ];

    await page.goto("/dashboard/brand");
    await noHorizontalScroll(page, "marca sem logo");
    await showsAll(page, "marca sem logo", [
      ...header,
      "O nome comercial e o logo aparecem para os seus clientes nas galerias.",
      "Nome comercial",
      "Logo",
      "Nenhum logo enviado",
      "Escolher arquivo",
      "PNG de até 2 MB.",
      "Salvar marca",
    ]);

    await page.locator('input[type="file"]').setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: pngOfSize(2_000),
    });
    await expect(page.getByText("logo.png")).toBeVisible();
    await page.getByRole("button", { name: "Salvar marca" }).click();
    await expect(page.getByRole("status")).toHaveText("Marca salva.");
    await noHorizontalScroll(page, "marca com logo");
    await showsAll(page, "marca com logo", [
      ...header,
      "Marca salva.",
      "Trocar logo",
      "PNG de até 2 MB.",
      "Salvar marca",
    ]);
    await expect(
      page.getByRole("img", { name: "Prévia do logo" }),
    ).toBeVisible();

    await page.goto("/dashboard/brand");
    await page.locator('input[type="file"]').setInputFiles({
      name: "foto.png",
      mimeType: "image/png",
      buffer: Buffer.from("isto não é um png"),
    });
    // The file name only shows once the form is hydrated; a click before that is a native submit.
    await expect(page.getByText("foto.png")).toBeVisible();
    await page.getByRole("button", { name: "Salvar marca" }).click();
    await expect(page.locator("#logo-error")).toBeVisible();
    await noHorizontalScroll(page, "marca com erro");
    await showsAll(page, "marca com erro", [
      ...header,
      "Envie um PNG de até 2 MB.",
      "Trocar logo",
    ]);

    await page.goto("/dashboard/password");
    await noHorizontalScroll(page, "trocar a senha");
    await showsAll(page, "trocar a senha", [
      ...header,
      "Trocar senha",
      "Ao salvar, as outras sessões abertas da sua conta são encerradas.",
      "Senha atual",
      "Nova senha",
      "Pelo menos 10 caracteres.",
      "Salvar nova senha",
    ]);
  });
});
