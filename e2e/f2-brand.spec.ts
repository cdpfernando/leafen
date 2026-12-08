import { expect, type Page, test } from "@playwright/test";
import {
  BASE_URL,
  createAccount,
  jpegOfSize,
  locationPath,
  logInAs,
  nextPost,
  pageWithoutScripts,
  pngOfSize,
  query,
} from "./f2-helpers.ts";

async function chooseLogo(page: Page, name: string, bytes: Buffer) {
  await page.locator('input[type="file"][name="logo"]').setInputFiles({
    name,
    mimeType: name.endsWith(".png") ? "image/png" : "image/jpeg",
    buffer: bytes,
  });
}

async function storedLogo(id: string) {
  const [row] = await query<{ content: Buffer; updated_at: Date }>(
    "select content, updated_at from photographer_logo where photographer_id = $1",
    [id],
  );
  return row;
}

async function businessName(id: string) {
  const [row] = await query<{ business_name: string }>(
    "select business_name from photographer where id = $1",
    [id],
  );
  return row.business_name;
}

test.describe("marca", () => {
  test("Marca no cabeçalho abre a página com o nome comercial", async ({
    page,
    context,
  }) => {
    const account = await createAccount("marca-tela", {
      businessName: "Luz de Outono",
    });
    await logInAs(context, account);
    await page.goto("/dashboard/password");
    await page
      .getByRole("navigation")
      .getByRole("link", { name: "Marca" })
      .click();
    await expect(page).toHaveURL(`${BASE_URL}/dashboard/brand`);
    await expect(
      page.getByRole("navigation").getByRole("link", { name: "Marca" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(page.getByLabel("Nome comercial")).toHaveValue(
      "Luz de Outono",
    );
    await expect(page.getByText("Nenhum logo enviado")).toBeVisible();
    await expect(page.getByText("Escolher arquivo")).toBeVisible();
  });

  test("PNG de 1,5 MB é salvo e aparece com Trocar logo e Marca salva", async ({
    page,
    context,
    browser,
  }) => {
    const account = await createAccount("logo-15");
    await logInAs(context, account);
    await page.goto("/dashboard/brand");
    const logo = pngOfSize(1_500_000);
    await chooseLogo(page, "logo.png", logo);
    await expect(page.getByText("logo.png")).toBeVisible();
    await page.getByRole("button", { name: "Salvar marca" }).click();

    await expect(page.getByRole("status")).toHaveText("Marca salva.");
    await expect(page.getByText("Trocar logo")).toBeVisible();
    await expect(page.getByText("Nenhum logo enviado")).toHaveCount(0);
    const preview = page.getByRole("img", { name: "Prévia do logo" });
    await expect(preview).toBeVisible();
    await expect
      .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(1);
    expect((await storedLogo(account.id)).content.equals(logo)).toBe(true);

    await page.goto("/dashboard/brand");
    await expect(page.getByText("Trocar logo")).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);

    // without scripts the form posts as HTML, and the answer is the 303 itself
    const plain = await pageWithoutScripts(browser, account);
    await plain.page.goto("/dashboard/brand");
    const again = pngOfSize(1_500_000, [20, 120, 60]);
    await chooseLogo(plain.page, "outro.png", again);
    const post = nextPost(plain.page, "/dashboard/brand");
    await plain.page.getByRole("button", { name: "Salvar marca" }).click();
    const response = await post;
    expect(response.status()).toBe(303);
    expect(locationPath(response)).toBe("/dashboard/brand");
    await expect(plain.page.getByRole("status")).toHaveText("Marca salva.");
    expect((await storedLogo(account.id)).content.equals(again)).toBe(true);
    await plain.context.close();
  });

  test("PNG de exatamente 2097152 bytes é aceito", async ({ browser }) => {
    const account = await createAccount("logo-limite");
    const { page, context } = await pageWithoutScripts(browser, account);
    await page.goto("/dashboard/brand");
    const logo = pngOfSize(2_097_152);
    await chooseLogo(page, "limite.png", logo);
    const post = nextPost(page, "/dashboard/brand");
    await page.getByRole("button", { name: "Salvar marca" }).click();
    const response = await post;
    expect(response.status()).toBe(303);
    expect(locationPath(response)).toBe("/dashboard/brand");
    await expect(page.getByRole("status")).toHaveText("Marca salva.");
    expect((await storedLogo(account.id)).content.equals(logo)).toBe(true);
    await context.close();
  });

  test("2097153 bytes mostram a mensagem sob o logo e mantêm o logo anterior", async ({
    page,
    context,
  }) => {
    const account = await createAccount("logo-grande", {
      businessName: "Nome Antigo",
    });
    await logInAs(context, account);
    await page.goto("/dashboard/brand");
    await chooseLogo(page, "antigo.png", pngOfSize(5_000));
    await page.getByRole("button", { name: "Salvar marca" }).click();
    await expect(page.getByRole("status")).toHaveText("Marca salva.");
    const before = await storedLogo(account.id);
    const previewSrc = await page
      .getByRole("img", { name: "Prévia do logo" })
      .getAttribute("src");

    await page.goto("/dashboard/brand");
    await page.getByLabel("Nome comercial").fill("Nome Novo");
    await chooseLogo(page, "grande.png", pngOfSize(2_097_153));
    const post = nextPost(page, "/dashboard/brand");
    await page.getByRole("button", { name: "Salvar marca" }).click();
    expect((await post).status()).toBe(200);

    const message = page.locator("#logo-error");
    await expect(message).toHaveText("Envie um PNG de até 2 MB.");
    // the refused file left the field, and its name left the logo area
    await expect(page.getByText("grande.png")).toHaveCount(0);
    await expect(
      page.getByText("PNG de até 2 MB.", { exact: true }),
    ).toBeVisible();
    const previewBox = await page
      .getByRole("img", { name: "Prévia do logo" })
      .boundingBox();
    const messageBox = await message.boundingBox();
    expect(previewBox && messageBox && messageBox.y > previewBox.y).toBe(true);
    await expect(
      page.getByRole("img", { name: "Prévia do logo" }),
    ).toHaveAttribute("src", previewSrc ?? "");
    await expect(page.getByLabel("Nome comercial")).toHaveValue("Nome Novo");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Marca");
    const after = await storedLogo(account.id);
    expect(after.content.equals(before.content)).toBe(true);
    expect(after.updated_at.getTime()).toBe(before.updated_at.getTime());
    expect(await businessName(account.id)).toBe("Nome Antigo");

    // a JPEG named .png is refused the same way
    await chooseLogo(page, "foto.png", jpegOfSize(4_000));
    await page.getByRole("button", { name: "Salvar marca" }).click();
    await expect(message).toHaveText("Envie um PNG de até 2 MB.");
    expect((await storedLogo(account.id)).content.equals(before.content)).toBe(
      true,
    );
  });

  test("nome novo aparece no campo e no cabeçalho com Marca salva", async ({
    page,
    context,
  }) => {
    const account = await createAccount("nome", {
      businessName: "Primeiro Nome",
    });
    await logInAs(context, account);
    await page.goto("/dashboard/brand");
    await expect(page.getByTestId("header-brand")).toHaveText("Primeiro Nome");
    await page.getByLabel("Nome comercial").fill("  Segundo Nome  ");
    await page.getByRole("button", { name: "Salvar marca" }).click();

    const banner = page.getByRole("status");
    await expect(banner).toHaveText("Marca salva.");
    await expect(banner).toHaveCSS("background-color", "rgb(213, 250, 219)");
    const bannerBox = await banner.boundingBox();
    const fieldBox = await page.getByLabel("Nome comercial").boundingBox();
    expect(bannerBox && fieldBox && bannerBox.y < fieldBox.y).toBe(true);
    await expect(page.getByLabel("Nome comercial")).toHaveValue("Segundo Nome");
    await expect(page.getByTestId("header-brand")).toHaveText("Segundo Nome");
    expect(await businessName(account.id)).toBe("Segundo Nome");

    await page.goto("/dashboard/brand");
    await expect(page.getByLabel("Nome comercial")).toHaveValue("Segundo Nome");
  });
});

test.describe("logo público", () => {
  test("responde 200 com o PNG, ETag e no-cache sem login, e 304 com o mesmo ETag", async ({
    playwright,
    page,
    context,
  }) => {
    const account = await createAccount("publico");
    await logInAs(context, account);
    await page.goto("/dashboard/brand");
    const logo = pngOfSize(3_000);
    await chooseLogo(page, "publico.png", logo);
    await page.getByRole("button", { name: "Salvar marca" }).click();
    await expect(page.getByRole("status")).toHaveText("Marca salva.");

    const anonymous = await playwright.request.newContext({
      baseURL: BASE_URL,
      storageState: { cookies: [], origins: [] },
    });
    const response = await anonymous.get(
      `/api/photographers/${account.id}/logo`,
    );
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/png");
    expect(response.headers()["cache-control"]).toContain("no-cache");
    const etag = response.headers().etag;
    expect(etag).toMatch(/^".+"$/);
    expect((await response.body()).equals(logo)).toBe(true);

    const again = await anonymous.get(`/api/photographers/${account.id}/logo`, {
      headers: { "If-None-Match": etag },
    });
    expect(again.status()).toBe(304);
    await anonymous.dispose();
  });

  test("responde 404 sem logo, a id inexistente e a id que não é uuid", async ({
    request,
  }) => {
    const account = await createAccount("sem-logo");
    for (const id of [
      account.id,
      "00000000-0000-4000-8000-000000000000",
      "nao-e-uuid",
    ]) {
      const response = await request.get(`/api/photographers/${id}/logo`);
      expect(response.status(), id).toBe(404);
    }
  });

  test("trocar o logo muda os bytes e o ETag", async ({
    page,
    context,
    request,
  }) => {
    const account = await createAccount("troca");
    await logInAs(context, account);
    await page.goto("/dashboard/brand");
    const first = pngOfSize(3_000, [10, 20, 30]);
    await chooseLogo(page, "um.png", first);
    await page.getByRole("button", { name: "Salvar marca" }).click();
    await expect(page.getByRole("status")).toHaveText("Marca salva.");
    const one = await request.get(`/api/photographers/${account.id}/logo`);
    const oldEtag = one.headers().etag;
    expect((await one.body()).equals(first)).toBe(true);

    const second = pngOfSize(4_000, [200, 100, 50]);
    await chooseLogo(page, "dois.png", second);
    await page.getByRole("button", { name: "Salvar marca" }).click();
    await expect(page.getByText("Trocar logo")).toBeVisible();
    await expect
      .poll(async () => (await storedLogo(account.id)).content.length)
      .toBe(4_000);

    const two = await request.get(`/api/photographers/${account.id}/logo`);
    expect(two.headers().etag).not.toBe(oldEtag);
    expect((await two.body()).equals(second)).toBe(true);
    const withOld = await request.get(`/api/photographers/${account.id}/logo`, {
      headers: { "If-None-Match": oldEtag },
    });
    expect(withOld.status()).toBe(200);
    expect((await withOld.body()).equals(second)).toBe(true);
  });
});

test.describe("cabeçalho", () => {
  test("mostra o nome comercial, o logo só quando existe e Marca, Senha e Sair", async ({
    page,
    context,
  }) => {
    const account = await createAccount("cabecalho", {
      businessName: "Ateliê Norte",
    });
    await logInAs(context, account);
    for (const path of [
      "/dashboard",
      "/dashboard/brand",
      "/dashboard/password",
    ]) {
      await page.goto(path);
      const header = page.getByRole("banner");
      await expect(
        header.getByRole("link", { name: "Leafen, painel" }),
      ).toBeVisible();
      await expect(
        header.getByRole("link", { name: "Trabalhos" }),
      ).toBeVisible();
      await expect(header.getByRole("link", { name: "Marca" })).toBeVisible();
      await expect(header.getByRole("link", { name: "Senha" })).toBeVisible();
      await expect(header.getByRole("button", { name: "Sair" })).toBeVisible();
      await expect(page.getByTestId("header-brand")).toHaveText("Ateliê Norte");
      await expect(header.getByRole("img")).toHaveCount(0);
    }

    await page.goto("/dashboard/brand");
    await chooseLogo(page, "norte.png", pngOfSize(2_000));
    await page.getByRole("button", { name: "Salvar marca" }).click();
    await expect(page.getByRole("status")).toHaveText("Marca salva.");
    const headerLogo = page
      .getByRole("banner")
      .getByRole("img", { name: "Logo de Ateliê Norte" });
    await expect(headerLogo).toBeVisible();
    expect(
      new URL((await headerLogo.getAttribute("src")) ?? "", BASE_URL).pathname,
    ).toBe(`/api/photographers/${account.id}/logo`);
    await expect
      .poll(() =>
        headerLogo.evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBe(1);

    await page.getByLabel("Nome comercial").fill("Ateliê Sul");
    await page.getByRole("button", { name: "Salvar marca" }).click();
    await expect(page.getByTestId("header-brand")).toHaveText("Ateliê Sul");
    await expect(
      page.getByRole("banner").getByText("Helena Viana"),
    ).toHaveCount(0);
  });

  test("a marca Leafen abre o painel", async ({ page, context }) => {
    const account = await createAccount("marca-leafen");
    await logInAs(context, account);
    await page.goto("/dashboard/password");
    await page.getByRole("link", { name: "Leafen, painel" }).click();
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
  });
});
