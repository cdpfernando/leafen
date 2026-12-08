import { expect, test } from "@playwright/test";
import { INVITE_CODES } from "./f2-env.ts";
import {
  BASE_URL,
  createAccount,
  locationPath,
  logInAs,
  nextPost,
  pageWithoutScripts,
  query,
  sessionCookie,
  uniqueEmail,
} from "./f2-helpers.ts";

// inside <main>: Next's route announcer is a role="alert" of its own
const BANNER = 'main [role="alert"]';

test.describe("cadastro", () => {
  test("envia businessName, email, code e password", async ({ browser }) => {
    // without scripts the browser posts the form's own fields, names unchanged
    const { page, context } = await pageWithoutScripts(browser);
    await page.goto("/signup");
    await page.getByLabel("Nome comercial").fill("Estúdio Campos");
    await page
      .getByLabel("E-mail profissional")
      .fill("cadastro-campos@example.com");
    await page
      .getByLabel("Código de convite")
      .fill(INVITE_CODES["cadastro-campos@example.com"]);
    await page.getByLabel("Senha", { exact: true }).fill("senha-campos-1");
    const request = page.waitForRequest((r) => r.method() === "POST");
    await page.getByRole("button", { name: "Criar estúdio" }).click();
    const body = (await request).postData() ?? "";
    for (const [name, value] of [
      ["businessName", "Estúdio Campos"],
      ["email", "cadastro-campos@example.com"],
      ["code", INVITE_CODES["cadastro-campos@example.com"]],
      ["password", "senha-campos-1"],
    ]) {
      expect(body).toMatch(new RegExp(`name="${name}"\r\n\r\n${value}\r\n`));
    }
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
    await context.close();
  });

  test("convite inválido mostra a faixa e mantém os campos", async ({
    page,
  }) => {
    await page.goto("/signup");
    await page.getByLabel("Nome comercial").fill("Estúdio Recusa");
    await page
      .getByLabel("E-mail profissional")
      .fill("cadastro-recusa@example.com");
    await page.getByLabel("Código de convite").fill("CODIGOERRADO");
    await page.getByLabel("Senha", { exact: true }).fill("senha-recusa-1");
    await page.getByRole("button", { name: "Criar estúdio" }).click();

    const banner = page.locator(BANNER).first();
    await expect(banner).toHaveText("E-mail ou código de convite inválido.");
    // the banner sits above the fields
    const bannerBox = await banner.boundingBox();
    const nameBox = await page.getByLabel("Nome comercial").boundingBox();
    expect(bannerBox && nameBox && bannerBox.y < nameBox.y).toBe(true);
    await expect(page.getByLabel("Nome comercial")).toHaveValue(
      "Estúdio Recusa",
    );
    await expect(page.getByLabel("E-mail profissional")).toHaveValue(
      "cadastro-recusa@example.com",
    );
    await expect(page.getByLabel("Código de convite")).toHaveValue(
      "CODIGOERRADO",
    );
    await expect(page.getByLabel("Senha", { exact: true })).toHaveValue("");
    expect(
      await query("select 1 from photographer where email = $1", [
        "cadastro-recusa@example.com",
      ]),
    ).toEqual([]);
  });

  test("convite válido grava leafen_session e responde 303 para /dashboard", async ({
    browser,
  }) => {
    const { page, context } = await pageWithoutScripts(browser);
    await page.goto("/signup");
    await page.getByLabel("Nome comercial").fill("Estúdio Válido");
    await page
      .getByLabel("E-mail profissional")
      .fill("cadastro-valido@example.com");
    await page
      .getByLabel("Código de convite")
      .fill(INVITE_CODES["cadastro-valido@example.com"]);
    await page.getByLabel("Senha", { exact: true }).fill("senha-valida-1");
    const post = nextPost(page, "/signup");
    await page.getByRole("button", { name: "Criar estúdio" }).click();
    const response = await post;
    expect(response.status()).toBe(303);
    expect(locationPath(response)).toBe("/dashboard");
    expect(await response.headerValue("set-cookie")).toMatch(/leafen_session=/);
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
    expect(await sessionCookie(context)).toBeDefined();
    await context.close();
    const [row] = await query<{ business_name: string }>(
      "select business_name from photographer where email = $1",
      ["cadastro-valido@example.com"],
    );
    expect(row.business_name).toBe("Estúdio Válido");
  });
});

test.describe("entrar", () => {
  test("e-mail com maiúsculas e espaços entra com cookie de 30 dias e 303 para /dashboard", async ({
    browser,
  }) => {
    const account = await createAccount("entrar");
    const { page, context } = await pageWithoutScripts(browser);
    await page.goto("/login");
    await page
      .getByLabel("E-mail profissional")
      .fill(`  ${account.email.toUpperCase()} `);
    await page.getByLabel("Senha", { exact: true }).fill(account.password);
    const post = nextPost(page, "/login");
    await page.getByRole("button", { name: "Acessar estúdio" }).click();
    const response = await post;
    expect(response.status()).toBe(303);
    const setCookie = (await response.headerValue("set-cookie")) ?? "";
    expect(setCookie).toMatch(/leafen_session=[^;]+;/);
    expect(setCookie).toMatch(/Max-Age=2592000/);
    expect(locationPath(response)).toBe("/dashboard");
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
    await context.close();
  });

  test("senha errada mostra a faixa e não grava cookie", async ({
    page,
    context,
  }) => {
    const account = await createAccount("errada");
    for (const [email, password] of [
      [account.email, "nao-e-a-senha-1"],
      [uniqueEmail("sem-conta"), account.password],
    ]) {
      await page.goto("/login");
      await page.getByLabel("E-mail profissional").fill(email);
      await page.getByLabel("Senha", { exact: true }).fill(password);
      const post = nextPost(page, "/login");
      await page.getByRole("button", { name: "Acessar estúdio" }).click();
      const response = await post;
      expect(await response.headerValue("set-cookie")).toBeNull();
      await expect(page.locator(BANNER).first()).toHaveText(
        "E-mail ou senha incorretos.",
      );
      await expect(page.getByLabel("E-mail profissional")).toHaveValue(email);
      await expect(page.getByLabel("Senha", { exact: true })).toHaveValue("");
    }
    expect(await sessionCookie(context)).toBeUndefined();
    await expect(page).toHaveURL(`${BASE_URL}/login`);
  });

  test("a 6ª tentativa mostra Muitas tentativas mesmo com a senha certa", async ({
    page,
  }) => {
    const account = await createAccount("tentativas");
    async function attempt(password: string) {
      await page.goto("/login");
      await page.getByLabel("E-mail profissional").fill(account.email);
      await page.getByLabel("Senha", { exact: true }).fill(password);
      const post = nextPost(page, "/login");
      await page.getByRole("button", { name: "Acessar estúdio" }).click();
      await post;
    }
    for (let i = 0; i < 5; i++) {
      await attempt("nao-e-a-senha-1");
      await expect(page.locator(BANNER).first()).toHaveText(
        "E-mail ou senha incorretos.",
      );
    }
    await attempt(account.password);
    await expect(page.locator(BANNER).first()).toHaveText(
      "Muitas tentativas. Tente de novo em 15 minutos.",
    );
    await expect(page).toHaveURL(`${BASE_URL}/login`);
  });
});

test.describe("sessão", () => {
  test("requisição logada reemite leafen_session com 30 dias", async ({
    page,
    context,
  }) => {
    const account = await createAccount("reemite");
    await logInAs(context, account);
    const before = await sessionCookie(context);
    const response = await page.goto("/dashboard/brand");
    expect(response?.status()).toBe(200);
    const setCookie = (await response?.headerValue("set-cookie")) ?? "";
    expect(setCookie).toMatch(/leafen_session=[^;]+;/);
    expect(setCookie).toMatch(/Max-Age=2592000/);
    const after = await sessionCookie(context);
    expect(after?.value).not.toBe(before?.value);
    expect(after?.expires).toBeGreaterThan(Date.now() / 1000 + 2592000 - 120);

    // a form send renews too; a prefetch (Accept */*) does not
    const send = await context.request.post("/dashboard/brand", {
      multipart: { businessName: account.businessName },
      maxRedirects: 0,
    });
    expect(send.headers()["set-cookie"] ?? "").toMatch(
      /leafen_session=[^;]+;.*Max-Age=2592000/,
    );
    const prefetch = await context.request.get("/dashboard/password", {
      headers: { Accept: "*/*" },
      maxRedirects: 0,
    });
    expect(prefetch.status()).toBe(200);
    expect(prefetch.headers()["set-cookie"] ?? "").not.toMatch(
      /leafen_session/,
    );
  });

  test("sem sessão válida /dashboard responde 303 para /login", async ({
    playwright,
  }) => {
    const live = await createAccount("versao", {});
    await query("update photographer set session_version = 2 where id = $1", [
      live.id,
    ]);
    const gone = await createAccount("apagada");
    const cookies: Array<[string, string | undefined, number]> = [
      ["sem cookie", undefined, 0],
      ["cookie que não abre", "lixo", 0],
      ["versão antiga", live.id, 1],
      ["conta apagada", gone.id, 1],
    ];
    await query("delete from photographer where id = $1", [gone.id]);
    for (const [label, value, version] of cookies) {
      const request = await playwright.request.newContext({
        baseURL: BASE_URL,
      });
      let header: Record<string, string> = {};
      if (value === "lixo") header = { Cookie: "leafen_session=lixo" };
      else if (value) {
        const { sealSession } = await import("../lib/session.ts");
        const { SESSION_SECRET } = await import("./f2-env.ts");
        const seal = await sealSession(
          { photographerId: value, sessionVersion: version },
          SESSION_SECRET,
        );
        header = { Cookie: `leafen_session=${seal}` };
      }
      for (const path of [
        "/dashboard",
        "/dashboard/brand",
        "/dashboard/password",
      ]) {
        const response = await request.get(path, {
          headers: header,
          maxRedirects: 0,
        });
        expect(response.status(), `${label} ${path}`).toBe(303);
        expect(locationPath(response), `${label} ${path}`).toBe("/login");
      }
      await request.dispose();
    }
  });

  test("logada, /login e /signup respondem 303 para /dashboard", async ({
    context,
  }) => {
    const account = await createAccount("logada");
    await logInAs(context, account);
    for (const path of ["/login", "/signup"]) {
      const response = await context.request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(303);
      expect(locationPath(response), path).toBe("/dashboard");
    }
  });

  test("/dashboard abre a lista de trabalhos", async ({ page, context }) => {
    const account = await createAccount("painel");
    await logInAs(context, account);
    const response = await page.goto("/dashboard");
    expect(response?.status()).toBe(200);
    // no redirect on the way (F3, AC 22)
    expect(response?.request().redirectedFrom()).toBeNull();
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Trabalhos",
    );
  });

  test("Sair apaga o cookie e volta ao login", async ({ page, context }) => {
    const account = await createAccount("sair");
    await logInAs(context, account);
    await page.goto("/dashboard/brand");
    const post = nextPost(page, "/logout");
    await page.getByRole("button", { name: "Sair" }).click();
    const response = await post;
    expect(response.status()).toBe(303);
    expect(locationPath(response)).toBe("/login");
    await expect(page).toHaveURL(`${BASE_URL}/login`);
    // the header's prefetches, sent before "Sair", must not write the cookie back as they land
    await page.waitForLoadState("networkidle");
    expect(await sessionCookie(context)).toBeUndefined();
    const after = await context.request.get("/dashboard/brand", {
      maxRedirects: 0,
    });
    expect(after.status()).toBe(303);
    expect(locationPath(after)).toBe("/login");
  });

  test("leafen_session é HttpOnly, SameSite=Lax e Path=/", async ({
    page,
    context,
  }) => {
    const account = await createAccount("atributos");
    await page.goto("/login");
    await page.getByLabel("E-mail profissional").fill(account.email);
    await page.getByLabel("Senha", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Acessar estúdio" }).click();
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
    const cookie = await sessionCookie(context);
    expect(cookie).toMatchObject({
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
    });
    expect(await page.evaluate(() => document.cookie)).not.toContain(
      "leafen_session",
    );
  });
});

test.describe("navegação", () => {
  test("os links levam entre entrar, cadastro e redefinir", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: "Esqueci minha senha" }).click();
    await expect(page).toHaveURL(`${BASE_URL}/reset-password`);
    await page.getByRole("link", { name: "Voltar para entrar" }).click();
    await expect(page).toHaveURL(`${BASE_URL}/login`);
    await page.getByRole("link", { name: "Criar conta de estúdio" }).click();
    await expect(page).toHaveURL(`${BASE_URL}/signup`);
    await page.getByRole("link", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(`${BASE_URL}/login`);
  });
});

test.describe("redefinir", () => {
  test("envia email, code e password e só mostra a faixa depois da recusa", async ({
    browser,
  }) => {
    // without scripts the browser posts the form's own fields, names unchanged
    const { page, context } = await pageWithoutScripts(browser);
    await page.goto("/reset-password");
    await expect(page.locator(BANNER)).toHaveCount(0);
    await page
      .getByLabel("E-mail profissional")
      .fill("redefinir-tela@example.com");
    await page.getByLabel("Código de convite").fill("CODIGOERRADO");
    await page
      .getByLabel("Nova senha", { exact: true })
      .fill("senha-nova-tela-1");
    const request = page.waitForRequest((r) => r.method() === "POST");
    await page.getByRole("button", { name: "Redefinir senha" }).click();
    const body = (await request).postData() ?? "";
    for (const [name, value] of [
      ["email", "redefinir-tela@example.com"],
      ["code", "CODIGOERRADO"],
      ["password", "senha-nova-tela-1"],
    ]) {
      expect(body).toMatch(
        new RegExp(`name="${name}"\\r\\n\\r\\n${value}\\r\\n`),
      );
    }
    await expect(page.locator(BANNER).first()).toHaveText(
      "E-mail ou código de convite inválido.",
    );
    await context.close();
  });

  test("entra no painel e derruba a outra sessão", async ({ browser }) => {
    const [row] = await query<{ id: string }>(
      "insert into photographer (email, password_hash, business_name) values ($1, 'x', 'Estúdio Redefinir') returning id",
      ["redefinir@example.com"],
    );
    const other = await browser.newContext();
    await logInAs(other, { id: row.id });
    expect(
      (
        await other.request.get(`${BASE_URL}/dashboard/brand`, {
          maxRedirects: 0,
        })
      ).status(),
    ).toBe(200);

    const { page, context } = await pageWithoutScripts(browser);
    await page.goto("/reset-password");
    await page.getByLabel("E-mail profissional").fill("redefinir@example.com");
    await page
      .getByLabel("Código de convite")
      .fill(INVITE_CODES["redefinir@example.com"]);
    await page
      .getByLabel("Nova senha", { exact: true })
      .fill("senha-redefinida-1");
    const post = nextPost(page, "/reset-password");
    await page.getByRole("button", { name: "Redefinir senha" }).click();
    const response = await post;
    expect(response.status()).toBe(303);
    expect(locationPath(response)).toBe("/dashboard");
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
    const [account] = await query<{ session_version: number }>(
      "select session_version from photographer where id = $1",
      [row.id],
    );
    expect(account.session_version).toBe(2);
    expect(
      (
        await page.request.get("/dashboard/brand", { maxRedirects: 0 })
      ).status(),
    ).toBe(200);

    const stale = await other.request.get(`${BASE_URL}/dashboard/brand`, {
      maxRedirects: 0,
    });
    expect(stale.status()).toBe(303);
    expect(locationPath(stale)).toBe("/login");
    await other.close();
    await context.close();
  });
});

test.describe("trocar a senha", () => {
  test("Senha no cabeçalho abre a página com currentPassword e newPassword", async ({
    page,
    context,
  }) => {
    const account = await createAccount("trocar-tela");
    await logInAs(context, account);
    await page.goto("/dashboard/brand");
    await page
      .getByRole("navigation")
      .getByRole("link", { name: "Senha" })
      .click();
    await expect(page).toHaveURL(`${BASE_URL}/dashboard/password`);
    await expect(
      page.getByRole("navigation").getByRole("link", { name: "Senha" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("navigation").getByRole("link", { name: "Marca" }),
    ).not.toHaveAttribute("aria-current", "page");
    await expect(
      page.getByLabel("Senha atual", { exact: true }),
    ).toHaveAttribute("name", "currentPassword");
    await expect(
      page.getByLabel("Nova senha", { exact: true }),
    ).toHaveAttribute("name", "newPassword");
  });

  test("mostra Senha alterada, mantém esta sessão e derruba a outra", async ({
    page,
    context,
    browser,
  }) => {
    const account = await createAccount("trocar");
    const other = await browser.newContext();
    await logInAs(other, account);

    // without scripts the form posts as HTML, and the answer is the 303 itself
    const plain = await pageWithoutScripts(browser, account);
    await plain.page.goto("/dashboard/password");
    await plain.page
      .getByLabel("Senha atual", { exact: true })
      .fill(account.password);
    await plain.page
      .getByLabel("Nova senha", { exact: true })
      .fill("nova-senha");
    const post = nextPost(plain.page, "/dashboard/password");
    await plain.page.getByRole("button", { name: "Salvar nova senha" }).click();
    const response = await post;
    expect(response.status()).toBe(303);
    expect(locationPath(response)).toBe("/dashboard/password");
    await expect(plain.page).toHaveURL(`${BASE_URL}/dashboard/password`);
    await expect(plain.page.getByRole("status")).toHaveText("Senha alterada.");

    const [row] = await query<{ session_version: number }>(
      "select session_version from photographer where id = $1",
      [account.id],
    );
    expect(row.session_version).toBe(2);
    const mine = await plain.context.request.get(
      `${BASE_URL}/dashboard/brand`,
      {
        maxRedirects: 0,
      },
    );
    expect(mine.status()).toBe(200);
    const stale = await other.request.get(`${BASE_URL}/dashboard/brand`, {
      maxRedirects: 0,
    });
    expect(stale.status()).toBe(303);
    expect(locationPath(stale)).toBe("/login");
    await other.close();
    await plain.context.close();

    // with scripts: the same change keeps this session, now on version 3
    await logInAs(context, account, 2);
    await page.goto("/dashboard/password");
    await page.getByLabel("Senha atual", { exact: true }).fill("nova-senha");
    await page.getByLabel("Nova senha", { exact: true }).fill("outra-senha-2");
    await page.getByRole("button", { name: "Salvar nova senha" }).click();
    await expect(page.getByRole("status")).toHaveText("Senha alterada.");
    await expect(page.getByLabel("Senha atual", { exact: true })).toHaveValue(
      "",
    );
    const kept = await context.request.get(`${BASE_URL}/dashboard/brand`, {
      maxRedirects: 0,
    });
    expect(kept.status()).toBe(200);
    const [after] = await query<{ session_version: number }>(
      "select session_version from photographer where id = $1",
      [account.id],
    );
    expect(after.session_version).toBe(3);
  });

  test("senha atual errada mostra a faixa", async ({ page, context }) => {
    const account = await createAccount("trocar-errada");
    await logInAs(context, account);
    await page.goto("/dashboard/password");
    await page.getByLabel("Senha atual", { exact: true }).fill("nao-e-a-atual");
    await page.getByLabel("Nova senha", { exact: true }).fill("senha-nova-123");
    await page.getByRole("button", { name: "Salvar nova senha" }).click();
    await expect(page.locator(BANNER).first()).toHaveText(
      "Senha atual incorreta.",
    );
    const [row] = await query<{ session_version: number }>(
      "select session_version from photographer where id = $1",
      [account.id],
    );
    expect(row.session_version).toBe(1);
  });
});

test.describe("senha", () => {
  test("o olho mostra e esconde cada campo de senha sem perder o valor", async ({
    page,
    context,
  }) => {
    const fields: Array<[string, string]> = [
      ["/login", "Senha"],
      ["/signup", "Senha"],
      ["/reset-password", "Nova senha"],
    ];
    for (const [path, label] of fields) {
      await page.goto(path);
      await toggle(label, path);
    }
    const account = await createAccount("olho");
    await logInAs(context, account);
    await page.goto("/dashboard/password");
    await toggle("Senha atual", "/dashboard/password");
    await toggle("Nova senha", "/dashboard/password");

    async function toggle(label: string, where: string) {
      const input = page.getByLabel(label, { exact: true });
      await input.fill("segredo-123");
      await expect(input, `${where} ${label}`).toHaveAttribute(
        "type",
        "password",
      );
      await page
        .getByRole("button", { name: `Mostrar ${label.toLowerCase()}` })
        .click();
      await expect(input, `${where} ${label}`).toHaveAttribute("type", "text");
      await expect(input).toHaveValue("segredo-123");
      await page
        .getByRole("button", { name: `Ocultar ${label.toLowerCase()}` })
        .click();
      await expect(input, `${where} ${label}`).toHaveAttribute(
        "type",
        "password",
      );
      await expect(input).toHaveValue("segredo-123");
    }
  });
});

test.describe("mensagens", () => {
  test("recusa do campo fica sob o campo no lugar da ajuda e os campos mantêm o que foi digitado", async ({
    page,
  }) => {
    await page.goto("/signup");
    const hint = page.getByText("Pelo menos 10 caracteres.");
    await expect(hint).toBeVisible();
    await page.getByLabel("Nome comercial").fill("Estúdio Curta");
    await page
      .getByLabel("E-mail profissional")
      .fill("cadastro-curta@example.com");
    await page
      .getByLabel("Código de convite")
      .fill(INVITE_CODES["cadastro-curta@example.com"]);
    await page.getByLabel("Senha", { exact: true }).fill("curta");
    await page.getByRole("button", { name: "Criar estúdio" }).click();

    const error = page.locator("#password-error");
    await expect(error).toHaveText("Pelo menos 10 caracteres.");
    await expect(error).toHaveCSS("color", "rgb(165, 58, 50)");
    await expect(page.locator("#password-hint")).toHaveCount(0);
    const fieldBox = await page
      .getByLabel("Senha", { exact: true })
      .boundingBox();
    const errorBox = await error.boundingBox();
    expect(fieldBox && errorBox && errorBox.y > fieldBox.y).toBe(true);
    await expect(
      page.locator(BANNER).filter({ hasText: "inválido" }),
    ).toHaveCount(0);
    await expect(page.getByLabel("Nome comercial")).toHaveValue(
      "Estúdio Curta",
    );
    await expect(page.getByLabel("E-mail profissional")).toHaveValue(
      "cadastro-curta@example.com",
    );
    await expect(page.getByLabel("Código de convite")).toHaveValue(
      INVITE_CODES["cadastro-curta@example.com"],
    );
    await expect(page.getByLabel("Senha", { exact: true })).toHaveValue("");
    expect(
      await query("select 1 from photographer where email = $1", [
        "cadastro-curta@example.com",
      ]),
    ).toEqual([]);
  });
});
