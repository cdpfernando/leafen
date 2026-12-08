import { expect, type Page, test } from "@playwright/test";
import {
  BASE_URL,
  createAccount,
  locationPath,
  logInAs,
  nextPost,
  pageWithoutScripts,
  query,
} from "./f2-helpers.ts";
import {
  addPhoto,
  clearFaults,
  createJob,
  failDeletes,
  jobPrefix,
  jpeg,
  keysUnder,
  readyPhoto,
} from "./f3-helpers.ts";

async function jobsOf(photographerId: string) {
  return query<{
    id: string;
    client_name: string;
    client_email: string;
    package_size: number;
  }>(
    "select id, client_name, client_email, package_size from job where photographer_id = $1 order by created_at",
    [photographerId],
  );
}

async function fill(
  page: Page,
  values: { clientName?: string; clientEmail?: string; packageSize?: string },
) {
  if (values.clientName !== undefined)
    await page.getByLabel("Nome do cliente").fill(values.clientName);
  if (values.clientEmail !== undefined)
    await page.getByLabel("E-mail do cliente").fill(values.clientEmail);
  if (values.packageSize !== undefined)
    await page
      .getByLabel("Tamanho do pacote (fotos incluídas)")
      .fill(values.packageSize);
}

test.describe("lista", () => {
  test("sem trabalho mostra Nenhum trabalho ainda com Trabalhos marcado", async ({
    page,
    context,
  }) => {
    const account = await createAccount("lista-vazia");
    await logInAs(context, account);
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { name: "Nenhum trabalho ainda" }),
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByRole("link", { name: "Criar trabalho" }),
    ).toHaveCount(2);
    await expect(
      page.getByRole("navigation").getByRole("link", { name: "Trabalhos" }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("cada linha mostra nome, Rascunho, pacote, fotos e data e abre o trabalho", async ({
    page,
    context,
  }) => {
    const account = await createAccount("lista");
    const other = await createAccount("lista-outra");
    // 10:00 and 10:01 of the 6th in São Paulo (13:00Z and 13:01Z); the newer one goes first
    const ten = await createJob(account.id, {
      clientName: "Às dez",
      packageSize: 1,
      createdAt: "2026-12-06T13:00:00Z",
    });
    const tenOne = await createJob(account.id, {
      clientName: "Às dez e um",
      packageSize: 30,
      createdAt: "2026-12-06T13:01:00Z",
    });
    await addPhoto(tenOne, "a.jpg", "uploading");
    await addPhoto(tenOne, "b.jpg", "failed");
    await addPhoto(ten, "c.jpg", "ready");
    const late = await createJob(account.id, {
      clientName: "Tarde da noite",
      createdAt: "2026-12-07T02:30:00Z",
    });
    const theirs = await createJob(other.id, { clientName: "Não é dela" });
    await addPhoto(theirs, "d.jpg", "ready");

    await logInAs(context, account);
    await page.goto("/dashboard");
    const rows = page.getByTestId("job-row");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText("Tarde da noite");
    await expect(rows.nth(0)).toContainText("06 dez 2026");
    await expect(rows.nth(0)).toContainText(/(^|\D)0 fotos/);
    await rows.nth(0).click();
    await expect(page).toHaveURL(`${BASE_URL}/dashboard/jobs/${late}`);
    await page.goto("/dashboard");
    await expect(rows.nth(1)).toContainText("Às dez e um");
    await expect(rows.nth(1)).toContainText("Rascunho");
    await expect(rows.nth(1)).toContainText("Pacote: 30 fotos");
    await expect(rows.nth(1)).toContainText("2 fotos");
    await expect(rows.nth(1)).toContainText("06 dez 2026");
    await expect(rows.nth(2)).toContainText("Às dez");
    await expect(rows.nth(2)).not.toContainText("Às dez e um");
    await expect(rows.nth(2)).toContainText("Pacote: 1 foto");
    await expect(rows.nth(2)).toContainText(/(^|\D)1 foto(?!s)/);
    await expect(page.getByText("Não é dela")).toHaveCount(0);

    await rows.nth(1).click();
    await expect(page).toHaveURL(`${BASE_URL}/dashboard/jobs/${tenOne}`);
  });
});

test.describe("novo trabalho", () => {
  test("Criar trabalho no cabeçalho e no vazio abre o formulário que envia clientName, clientEmail e packageSize", async ({
    browser,
  }) => {
    const account = await createAccount("novo-campos");
    const { page, context } = await pageWithoutScripts(browser, account);
    for (const which of [0, 1]) {
      await page.goto("/dashboard");
      await page
        .getByRole("main")
        .getByRole("link", { name: "Criar trabalho" })
        .nth(which)
        .click();
      await expect(page).toHaveURL(`${BASE_URL}/dashboard/jobs/new`);
    }
    await fill(page, {
      clientName: "Clara Mendes",
      clientEmail: "clara.mendes@email.com.br",
      packageSize: "30",
    });
    const request = page.waitForRequest((r) => r.method() === "POST");
    await page.getByRole("button", { name: "Criar trabalho" }).click();
    const body = (await request).postData() ?? "";
    for (const [name, value] of [
      ["clientName", "Clara Mendes"],
      ["clientEmail", "clara.mendes@email.com.br"],
      ["packageSize", "30"],
    ])
      expect(body).toMatch(new RegExp(`name="${name}"\r\n\r\n${value}\r\n`));
    await context.close();
  });

  test("campos válidos respondem 303 para a página do trabalho", async ({
    browser,
  }) => {
    const account = await createAccount("novo-valido");
    const { page, context } = await pageWithoutScripts(browser, account);
    await page.goto("/dashboard/jobs/new");
    await fill(page, {
      clientName: "  Clara Mendes ",
      clientEmail: " Clara@Email.com.br",
      packageSize: "30",
    });
    const post = nextPost(page, "/dashboard/jobs/new");
    await page.getByRole("button", { name: "Criar trabalho" }).click();
    const response = await post;
    expect(response.status()).toBe(303);
    const [job] = await jobsOf(account.id);
    expect(job).toMatchObject({
      client_name: "Clara Mendes",
      client_email: "clara@email.com.br",
      package_size: 30,
    });
    expect(locationPath(response)).toBe(`/dashboard/jobs/${job.id}`);
    await expect(page).toHaveURL(`${BASE_URL}/dashboard/jobs/${job.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Clara Mendes",
    );
    await expect(page.getByTestId("package-line")).toHaveText(
      "Pacote: 30 fotos",
    );
    await context.close();
  });

  test("pacote recusado mostra a mensagem sob o campo e mantém os outros campos", async ({
    page,
    context,
  }) => {
    const account = await createAccount("novo-pacote");
    await logInAs(context, account);
    await page.goto("/dashboard/jobs/new");
    await fill(page, {
      clientName: "Clara Mendes",
      clientEmail: "clara.mendes@email.com.br",
      packageSize: "0",
    });
    await page.getByRole("button", { name: "Criar trabalho" }).click();
    const field = page.getByLabel("Tamanho do pacote (fotos incluídas)");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    const message = page.locator("#packageSize-error");
    await expect(message).toHaveText("Informe um número de 1 a 1000.");
    // under the field
    const fieldBox = await field.boundingBox();
    const messageBox = await message.boundingBox();
    expect(messageBox?.y ?? 0).toBeGreaterThan(fieldBox?.y ?? 0);
    await expect(page.getByLabel("Nome do cliente")).toHaveValue(
      "Clara Mendes",
    );
    await expect(page.getByLabel("E-mail do cliente")).toHaveValue(
      "clara.mendes@email.com.br",
    );
    await expect(field).toHaveValue("0");
    expect(await jobsOf(account.id)).toEqual([]);
  });

  test("nome e e-mail recusados mostram as duas mensagens de uma vez", async ({
    page,
    context,
  }) => {
    const account = await createAccount("novo-nome-email");
    await logInAs(context, account);
    await page.goto("/dashboard/jobs/new");
    await fill(page, {
      clientName: "   ",
      clientEmail: "clara mendes@email.com.br",
      packageSize: "30",
    });
    await page.getByRole("button", { name: "Criar trabalho" }).click();
    await expect(page.locator("#clientName-error")).toHaveText(
      "Informe o nome do cliente, com até 80 caracteres.",
    );
    await expect(page.locator("#clientEmail-error")).toHaveText(
      "Informe um e-mail válido.",
    );
    await expect(page.locator("#packageSize-error")).toHaveCount(0);
    expect(await jobsOf(account.id)).toEqual([]);
  });

  test("Cancelar e Voltar para trabalhos levam à lista sem gravar nada", async ({
    page,
    context,
  }) => {
    const account = await createAccount("novo-cancelar");
    await logInAs(context, account);
    for (const name of ["Cancelar", "Voltar para trabalhos"]) {
      await page.goto("/dashboard/jobs/new");
      await fill(page, {
        clientName: "Clara",
        clientEmail: "clara@email.com",
        packageSize: "30",
      });
      await page.getByRole("link", { name }).click();
      await expect(page, name).toHaveURL(`${BASE_URL}/dashboard`);
    }
    expect(await jobsOf(account.id)).toEqual([]);

    const job = await createJob(account.id);
    await page.goto(`/dashboard/jobs/${job}`);
    await page.getByRole("link", { name: "Voltar para trabalhos" }).click();
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
  });
});

test.describe("editar", () => {
  test("Editar abre os campos preenchidos e Salvar responde 303 com os valores novos", async ({
    browser,
  }) => {
    const account = await createAccount("editar");
    const job = await createJob(account.id, {
      clientName: "Clara Mendes",
      clientEmail: "clara.mendes@email.com.br",
      packageSize: 30,
    });
    const { page, context } = await pageWithoutScripts(browser, account);
    await page.goto(`/dashboard/jobs/${job}`);
    await page.getByRole("link", { name: "Editar" }).click();
    await expect(page).toHaveURL(`${BASE_URL}/dashboard/jobs/${job}/edit`);
    await expect(page.getByLabel("Nome do cliente")).toHaveValue(
      "Clara Mendes",
    );
    await expect(page.getByLabel("E-mail do cliente")).toHaveValue(
      "clara.mendes@email.com.br",
    );
    await expect(
      page.getByLabel("Tamanho do pacote (fotos incluídas)"),
    ).toHaveValue("30");

    await fill(page, {
      clientName: " Ana Souza ",
      clientEmail: "Ana@Email.com",
      packageSize: "48",
    });
    const post = nextPost(page, `/dashboard/jobs/${job}/edit`);
    await page.getByRole("button", { name: "Salvar" }).click();
    const response = await post;
    expect(response.status()).toBe(303);
    expect(locationPath(response)).toBe(`/dashboard/jobs/${job}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Ana Souza",
    );
    await expect(page.getByTestId("package-line")).toHaveText(
      "Pacote: 48 fotos",
    );
    expect((await jobsOf(account.id))[0]).toMatchObject({
      client_name: "Ana Souza",
      client_email: "ana@email.com",
      package_size: 48,
    });
    await context.close();
  });

  test("recusa mostra a mensagem e Cancelar e Voltar não mudam nada", async ({
    page,
    context,
  }) => {
    const account = await createAccount("editar-recusa");
    const job = await createJob(account.id, {
      clientName: "Clara Mendes",
      packageSize: 30,
    });
    await logInAs(context, account);
    await page.goto(`/dashboard/jobs/${job}/edit`);
    await fill(page, { clientName: "Mudou", packageSize: "1001" });
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.locator("#packageSize-error")).toHaveText(
      "Informe um número de 1 a 1000.",
    );
    expect((await jobsOf(account.id))[0]).toMatchObject({
      client_name: "Clara Mendes",
      package_size: 30,
    });

    for (const [name, path] of [
      ["Cancelar", `/dashboard/jobs/${job}`],
      ["Voltar para trabalhos", "/dashboard"],
    ]) {
      await page.goto(`/dashboard/jobs/${job}/edit`);
      await fill(page, { clientName: "Outro nome", packageSize: "5" });
      await page.getByRole("link", { name }).click();
      await expect(page, name).toHaveURL(`${BASE_URL}${path}`);
    }
    expect((await jobsOf(account.id))[0]).toMatchObject({
      client_name: "Clara Mendes",
      package_size: 30,
    });
  });
});

test.describe("apagar trabalho", () => {
  test("Apagar trabalho abre a caixa com o nome e as fotos e Cancelar não muda nada", async ({
    page,
    context,
  }) => {
    const account = await createAccount("apagar-caixa");
    await logInAs(context, account);
    for (const [count, text] of [
      [0, "Isso não pode ser desfeito."],
      [1, "A foto será apagada. Isso não pode ser desfeito."],
      [3, "As 3 fotos serão apagadas. Isso não pode ser desfeito."],
    ] as const) {
      const job = await createJob(account.id, { clientName: "Ana Souza" });
      for (let i = 0; i < count; i++)
        await addPhoto(job, `f${i}.jpg`, i === 0 ? "uploading" : "failed");
      await page.goto(`/dashboard/jobs/${job}/edit`);
      await page.getByRole("button", { name: "Apagar trabalho" }).click();
      const box = page.getByRole("dialog");
      await expect(box).toBeVisible();
      await expect(
        box.getByRole("heading", { name: "Apagar o trabalho de Ana Souza?" }),
      ).toBeVisible();
      await expect(box.getByText(text, { exact: true })).toBeVisible();
      await box.getByRole("button", { name: "Cancelar" }).click();
      await expect(box).toBeHidden();
      expect(
        await query("select id from job where id = $1", [job]),
      ).toHaveLength(1);
    }
  });

  test("confirmar apaga os objetos e as linhas e responde 303 para a lista", async ({
    browser,
  }) => {
    const account = await createAccount("apagar-ok");
    const job = await createJob(account.id, { clientName: "Ana Souza" });
    const kept = await createJob(account.id, { clientName: "Fica" });
    await readyPhoto(account.id, job, "pronta.jpg", await jpeg());
    await readyPhoto(account.id, kept, "fica.jpg", await jpeg());
    const failed = await addPhoto(job, "falhou.jpg", "failed");
    const uploading = await addPhoto(job, "enviando.jpg", "uploading");
    const { putObject } = await import("./f3-helpers.ts");
    for (const id of [failed, uploading])
      await putObject(
        `${jobPrefix(account.id, job)}photos/${id}/original`,
        await jpeg(),
      );
    expect(await keysUnder(jobPrefix(account.id, job))).toHaveLength(4);

    const { page, context } = await pageWithoutScripts(browser, account);
    await page.goto(`/dashboard/jobs/${job}/edit`);
    await page.getByRole("button", { name: "Apagar trabalho" }).click();
    const post = nextPost(page, `/dashboard/jobs/${job}/edit`);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Apagar trabalho" })
      .click();
    const response = await post;
    expect(response.status()).toBe(303);
    expect(locationPath(response)).toBe("/dashboard");
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
    await expect(page.getByText("Ana Souza")).toHaveCount(0);
    await expect(page.getByText("Fica")).toBeVisible();
    expect(await keysUnder(jobPrefix(account.id, job))).toEqual([]);
    expect(await keysUnder(jobPrefix(account.id, kept))).toHaveLength(2);
    expect(await query("select id from job where id = $1", [job])).toEqual([]);
    expect(
      await query("select id from photo where job_id = $1", [job]),
    ).toEqual([]);
    await context.close();
  });

  test("falha do armazenamento mantém a caixa com a faixa e a nova tentativa apaga", async ({
    page,
    context,
  }) => {
    const account = await createAccount("apagar-falha");
    const job = await createJob(account.id, { clientName: "Ana Souza" });
    const ids = [];
    for (const name of ["a.jpg", "b.jpg", "c.jpg"])
      ids.push(await readyPhoto(account.id, job, name, await jpeg()));
    const keys = await keysUnder(jobPrefix(account.id, job));
    await failDeletes(keys[1]);
    try {
      await logInAs(context, account);
      await page.goto(`/dashboard/jobs/${job}/edit`);
      await page.getByRole("button", { name: "Apagar trabalho" }).click();
      const box = page.getByRole("dialog");
      await box.getByRole("button", { name: "Apagar trabalho" }).click();
      const strip = box.getByRole("alert");
      await expect(strip).toHaveText(
        "Não foi possível apagar agora. Tente de novo.",
      );
      await expect(box).toBeVisible();
      // the strip sits above the box
      const stripBox = await strip.boundingBox();
      const heading = await box
        .getByRole("heading", { name: "Apagar o trabalho de Ana Souza?" })
        .boundingBox();
      expect(stripBox?.y ?? 0).toBeLessThan(heading?.y ?? 0);
      expect(
        await query("select id from photo where job_id = $1", [job]),
      ).toHaveLength(3);
      expect(
        await query("select id from job where id = $1", [job]),
      ).toHaveLength(1);

      await clearFaults();
      await box.getByRole("button", { name: "Apagar trabalho" }).click();
      await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
      expect(await keysUnder(jobPrefix(account.id, job))).toEqual([]);
      expect(await query("select id from job where id = $1", [job])).toEqual(
        [],
      );
    } finally {
      await clearFaults();
    }
  });
});

test.describe("posse", () => {
  test("toda rota do trabalho responde 404 para outra fotógrafa, id inexistente, id que não é uuid e fora de draft", async ({
    browser,
  }) => {
    const owner = await createAccount("posse-dona");
    const stranger = await createAccount("posse-outra");
    const theirs = await createJob(owner.id, { clientName: "Dela" });
    const photo = await readyPhoto(owner.id, theirs, "dela.jpg", await jpeg());
    const selecting = await createJob(stranger.id, {
      clientName: "Em seleção",
      status: "in_selection",
    });
    const selectingPhoto = await addPhoto(selecting, "x.jpg", "uploading");
    const missing = "00000000-0000-4000-8000-000000000000";

    const { context } = await pageWithoutScripts(browser, stranger);
    const register = {
      fileName: "nova.jpg",
      byteSize: 10,
      contentType: "image/jpeg",
    };
    for (const [label, id, photoId] of [
      ["de outra fotógrafa", theirs, photo],
      ["inexistente", missing, photo],
      ["não é uuid", "nao-e-uuid", photo],
      ["fora de draft", selecting, selectingPhoto],
    ]) {
      const get = (path: string) =>
        context.request.get(path, { maxRedirects: 0 });
      const post = (path: string, data?: unknown) =>
        context.request.post(path, { data, maxRedirects: 0 });
      expect((await get(`/dashboard/jobs/${id}`)).status(), label).toBe(404);
      expect((await get(`/dashboard/jobs/${id}/edit`)).status(), label).toBe(
        404,
      );
      // the Server Actions post to the page they live on
      expect(
        (
          await post(`/dashboard/jobs/${id}/edit`, { clientName: "x" })
        ).status(),
        label,
      ).toBe(404);
      expect((await post(`/dashboard/jobs/${id}`, {})).status(), label).toBe(
        404,
      );
      expect(
        (await post(`/dashboard/jobs/${id}/photos`, register)).status(),
        label,
      ).toBe(404);
      expect(
        (
          await post(`/dashboard/jobs/${id}/photos/${photoId}/preview`)
        ).status(),
        label,
      ).toBe(404);
    }
    expect(
      await query("select id from photo where file_name = 'nova.jpg'"),
    ).toEqual([]);
    expect(
      await query("select client_name from job where id = $1", [theirs]),
    ).toEqual([{ client_name: "Dela" }]);

    // her own job: a photoId of another job, and one that is not a uuid
    const own = await createJob(stranger.id, { clientName: "Minha" });
    for (const photoId of [photo, "nao-e-uuid"])
      expect(
        (
          await context.request.post(
            `/dashboard/jobs/${own}/photos/${photoId}/preview`,
          )
        ).status(),
        photoId,
      ).toBe(404);
    await context.close();

    // the Server Actions themselves, sent by a page of the owner with another session's cookie
    const ownerPage = await pageWithoutScripts(browser, owner);
    await ownerPage.page.goto(`/dashboard/jobs/${theirs}`);
    await ownerPage.context.clearCookies();
    await logInAs(ownerPage.context, stranger);
    await ownerPage.page.getByRole("button", { name: "Apagar" }).click();
    const deletePhoto = nextPost(ownerPage.page, `/dashboard/jobs/${theirs}`);
    await ownerPage.page
      .getByRole("dialog")
      .getByRole("button", { name: "Apagar foto" })
      .click();
    expect((await deletePhoto).status()).toBe(404);
    expect(
      await query("select id from photo where id = $1", [photo]),
    ).toHaveLength(1);
    await ownerPage.context.close();

    // no session: the proxy's 303 to the login
    const anonymous = await browser.newContext({ baseURL: BASE_URL });
    for (const path of [
      `/dashboard/jobs/new`,
      `/dashboard/jobs/${theirs}`,
      `/dashboard/jobs/${theirs}/photos`,
    ]) {
      const response = await anonymous.request.fetch(path, {
        method: path.endsWith("/photos") ? "POST" : "GET",
        maxRedirects: 0,
      });
      expect(response.status(), path).toBe(303);
      expect(locationPath(response), path).toBe("/login");
    }
    await anonymous.close();
  });
});

test.describe("cabeçalho", () => {
  test("Trabalhos fica marcado nas páginas de trabalho e leva à lista com a marca Leafen", async ({
    page,
    context,
  }) => {
    const account = await createAccount("cabecalho-trabalhos");
    const job = await createJob(account.id);
    await logInAs(context, account);
    for (const path of [
      "/dashboard",
      "/dashboard/jobs/new",
      `/dashboard/jobs/${job}`,
      `/dashboard/jobs/${job}/edit`,
    ]) {
      await page.goto(path);
      const nav = page.getByRole("navigation");
      await expect(
        nav.getByRole("link", { name: "Trabalhos" }),
        path,
      ).toHaveAttribute("aria-current", "page");
      for (const name of ["Marca", "Senha"])
        await expect(nav.getByRole("link", { name }), path).not.toHaveAttribute(
          "aria-current",
          "page",
        );
      await expect(nav.getByRole("button", { name: "Sair" })).toBeVisible();
    }
    await page.goto("/dashboard/brand");
    await page
      .getByRole("navigation")
      .getByRole("link", { name: "Trabalhos" })
      .click();
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
    await page.goto(`/dashboard/jobs/${job}`);
    await page.getByRole("link", { name: "Leafen, painel" }).click();
    await expect(page).toHaveURL(`${BASE_URL}/dashboard`);
  });
});
