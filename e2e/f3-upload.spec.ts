import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, type Route, test } from "@playwright/test";
import {
  BASE_URL,
  createAccount,
  locationPath,
  logInAs,
  pageWithoutScripts,
  query,
} from "./f2-helpers.ts";
import { APP_ORIGIN, R2_ENV } from "./f3-env.ts";
import {
  addPhoto,
  asJpeg,
  card,
  clearFaults,
  createJob,
  failDeletes,
  heic,
  jobPrefix,
  jpeg,
  keysUnder,
  photos,
  putObject,
  readyPhoto,
  selectPhotos,
  type Upload,
} from "./f3-helpers.ts";

const S3 = `${R2_ENV.R2_ENDPOINT}/**`;

async function openJob(
  page: Page,
  context: Parameters<typeof logInAs>[0],
  tag: string,
  setup?: (owner: string, job: string) => Promise<void>,
) {
  const account = await createAccount(tag);
  const job = await createJob(account.id, { packageSize: 30 });
  if (setup) await setup(account.id, job);
  await logInAs(context, account);
  await page.goto(`/dashboard/jobs/${job}`);
  return { owner: account.id, job };
}

/** Holds every PUT to the bucket until `release` is called. */
async function holdUploads(page: Page) {
  const held: Route[] = [];
  let open = false;
  await page.route(S3, async (route) => {
    if (route.request().method() !== "PUT" || open) return route.continue();
    held.push(route);
  });
  return {
    held,
    async release() {
      open = true;
      for (const route of held.splice(0)) await route.continue();
    },
  };
}

const notSent = (page: Page) => page.locator("details");

/** Temporary folders the browser may still be reading; removed once the test is over. */
const cleanups: Array<() => void> = [];
test.afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

test.describe("envio", () => {
  test("Selecionar fotos abre a escolha de vários JPEG e PNG e Selecionar pasta a de pasta", async ({
    page,
    context,
  }) => {
    const { job } = await openJob(page, context, "escolher");
    const photosChooser = page.waitForEvent("filechooser");
    await page.getByText("Selecionar fotos", { exact: true }).click();
    const chooser = await photosChooser;
    expect(chooser.isMultiple()).toBe(true);
    expect(await chooser.element().getAttribute("accept")).toBe(
      "image/jpeg,image/png",
    );
    await chooser.setFiles([asJpeg("IMG_0001.JPG", await jpeg())]);
    await expect(card(page, "IMG_0001.JPG").getByRole("img")).toBeVisible();

    const dir = mkdtempSync(join(tmpdir(), "leafen-pasta-"));
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
    {
      mkdirSync(join(dir, "sub"));
      writeFileSync(join(dir, "IMG_0002.JPG"), await jpeg());
      writeFileSync(join(dir, "sub", "IMG_0003.JPG"), await jpeg());
      writeFileSync(join(dir, ".DS_Store"), "x");
      const folderChooser = page.waitForEvent("filechooser");
      await page.getByText("Selecionar pasta", { exact: true }).click();
      const folder = await folderChooser;
      expect(
        await folder
          .element()
          .evaluate((input: HTMLInputElement) =>
            input.hasAttribute("webkitdirectory"),
          ),
      ).toBe(true);
      await folder.setFiles(dir);
    }
    await expect(card(page, "IMG_0003.JPG").getByRole("img")).toBeVisible();
    expect((await photos(job)).map((p) => [p.file_name, p.status])).toEqual([
      ["IMG_0001.JPG", "ready"],
      ["IMG_0002.JPG", "ready"],
      ["IMG_0003.JPG", "ready"],
    ]);
    await expect(notSent(page)).toHaveCount(0);
  });

  test("arquivos soltos na área são enviados como selecionados", async ({
    page,
    context,
  }) => {
    const { job } = await openJob(page, context, "soltar");
    const bytes = [...(await jpeg())];
    const transfer = await page.evaluateHandle((data) => {
      const dt = new DataTransfer();
      for (const name of ["IMG_0010.JPG", "IMG_0011.JPG"])
        dt.items.add(
          new File([new Uint8Array(data)], name, { type: "image/jpeg" }),
        );
      return dt;
    }, bytes);
    const area = page.getByRole("region", { name: "Envio de fotografias" });
    await expect(area).toContainText("Arraste as fotos ou selecione a pasta");
    await area.dispatchEvent("dragover", { dataTransfer: transfer });
    await area.dispatchEvent("drop", { dataTransfer: transfer });
    await expect(card(page, "IMG_0011.JPG").getByRole("img")).toBeVisible();
    await expect(card(page, "IMG_0010.JPG").getByRole("img")).toBeVisible();
    expect((await photos(job)).map((p) => p.status)).toEqual([
      "ready",
      "ready",
    ]);
  });

  test("3 JPEGs novos viram 3 fotos ready e a barra termina em 3 de 3", async ({
    page,
    context,
  }) => {
    const { owner, job } = await openJob(page, context, "tres");
    const registered: number[] = [];
    page.on("response", (response) => {
      if (
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === `/dashboard/jobs/${job}/photos`
      )
        registered.push(response.status());
    });
    await selectPhotos(page, [
      asJpeg("IMG_0001.JPG", await jpeg()),
      asJpeg("IMG_0002.JPG", await jpeg()),
      asJpeg("IMG_0003.JPG", await jpeg()),
    ]);
    await expect(page.getByTestId("progress")).toHaveText("3 de 3");
    await expect(page.getByTestId("photo-card").getByRole("img")).toHaveCount(
      3,
    );
    expect(registered).toEqual([201, 201, 201]);
    const rows = await photos(job);
    expect(rows.map((p) => p.status)).toEqual(["ready", "ready", "ready"]);
    const keys = await keysUnder(jobPrefix(owner, job));
    for (const row of rows) {
      expect(keys).toContain(
        `${jobPrefix(owner, job)}photos/${row.id}/original`,
      );
      expect(keys).toContain(
        `${jobPrefix(owner, job)}photos/${row.id}/preview.jpg`,
      );
    }
  });

  test("durante o lote mostra o aviso, a barra e Enviando nos cartões", async ({
    page,
    context,
  }) => {
    await openJob(page, context, "durante", async (owner, job) => {
      await readyPhoto(owner, job, "IMG_0001.JPG", await jpeg());
    });
    const gate = await holdUploads(page);
    await selectPhotos(page, [
      asJpeg("IMG_0001.JPG", await jpeg()),
      asJpeg("IMG_0002.JPG", await jpeg()),
      asJpeg("IMG_0003.JPG", await jpeg()),
    ]);
    await expect(
      page.getByText("Mantenha esta página aberta até terminar"),
    ).toBeVisible();
    await expect(page.getByText("1 já estavam no trabalho")).toBeVisible();
    await expect(page.getByTestId("progress")).toHaveText("0 de 2");
    for (const name of ["IMG_0002.JPG", "IMG_0003.JPG"])
      await expect(card(page, name)).toContainText("Enviando");
    await expect(card(page, "IMG_0001.JPG").getByRole("img")).toBeVisible();
    // no "Apagar" on a card being sent
    await expect(
      card(page, "IMG_0002.JPG").getByRole("button", { name: "Apagar" }),
    ).toHaveCount(0);
    await expect.poll(() => gate.held.length).toBe(2);
    await gate.release();
    await expect(page.getByTestId("progress")).toHaveText("2 de 2");
  });

  test("arquivos que não servem ficam em Não enviados e o resto do lote segue", async ({
    page,
    context,
  }) => {
    const { job } = await openJob(page, context, "nao-servem");
    // past Playwright's 50 MB limit for an in-memory file: from disk
    const dir = mkdtempSync(join(tmpdir(), "leafen-grande-"));
    const huge = join(dir, "IMG_0533.JPG");
    const bytes = Buffer.alloc(52_428_801, 0x11);
    bytes.set([0xff, 0xd8, 0xff, 0xe0]);
    writeFileSync(huge, bytes);
    const asPng = await jpeg();
    const chooser = page.waitForEvent("filechooser");
    await page.getByText("Selecionar fotos", { exact: true }).click();
    const smallFiles: Upload[] = [
      { name: "IMG_0412.HEIC", mimeType: "image/heic", buffer: heic() },
      {
        name: "notas.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from("isto é um texto, não uma foto"),
      },
      { name: "IMG_0001.png", mimeType: "image/png", buffer: asPng },
      asJpeg("IMG_0002.JPG", await jpeg()),
    ];
    for (const file of smallFiles)
      writeFileSync(join(dir, file.name), file.buffer);
    // the browser reads the files as it sends them: the folder goes at the end of the test
    await (await chooser).setFiles([
      join(dir, "IMG_0412.HEIC"),
      join(dir, "notas.jpg"),
      huge,
      join(dir, "IMG_0001.png"),
      join(dir, "IMG_0002.JPG"),
    ]);
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
    await expect(page.getByTestId("progress")).toHaveText("2 de 2");
    const list = notSent(page);
    await expect(list.locator("summary")).toContainText("Não enviados (3)");
    await expect(list.getByRole("listitem")).toHaveText([
      "IMG_0412.HEIC — Exporte em JPEG",
      "notas.jpg — Exporte em JPEG",
      "IMG_0533.JPG — Maior que 50 MB",
    ]);
    expect((await photos(job)).map((p) => [p.file_name, p.status])).toEqual([
      ["IMG_0001.png", "ready"],
      ["IMG_0002.JPG", "ready"],
    ]);
    // the arrow closes and opens it
    await list.locator("summary").click();
    await expect(list.getByRole("listitem").first()).toBeHidden();
    await list.locator("summary").click();
    await expect(list.getByRole("listitem").first()).toBeVisible();
  });

  test("selecionar a pasta de novo pula as prontas e termina as que não terminaram", async ({
    page,
    context,
  }) => {
    const files: Upload[] = [];
    for (const n of [1, 2, 3, 4, 5])
      files.push(
        asJpeg(
          `IMG_000${n}.JPG`,
          await jpeg(64, 48, { r: 40 * n, g: 90, b: 60 }),
        ),
      );
    let pendingId = "";
    const { job } = await openJob(
      page,
      context,
      "retomar",
      async (owner, j) => {
        await readyPhoto(owner, j, files[0].name, files[0].buffer);
        await readyPhoto(owner, j, files[1].name, files[1].buffer);
        pendingId = await addPhoto(
          j,
          files[2].name,
          "uploading",
          files[2].buffer.length,
        );
      },
    );
    await expect(card(page, files[2].name)).toContainText(
      "Envio não terminou — selecione a pasta de novo",
    );
    await selectPhotos(page, files);
    await expect(page.getByText("2 já estavam no trabalho")).toBeVisible();
    await expect(page.getByTestId("progress")).toHaveText("3 de 3");
    const rows = await photos(job);
    expect(rows.map((p) => [p.file_name, p.status])).toEqual(
      files.map((f) => [f.name, "ready"]),
    );
    expect(rows.find((p) => p.file_name === files[2].name)?.id).toBe(pendingId);
  });

  test("mesmo nome com outro tamanho fica em Não enviados", async ({
    page,
    context,
  }) => {
    const small = await jpeg(64, 48);
    const { job } = await openJob(page, context, "mesmo-nome", async (o, j) => {
      await readyPhoto(o, j, "IMG_0001.JPG", small);
    });
    await selectPhotos(page, [
      asJpeg("IMG_0001.JPG", await jpeg(640, 480)),
      asJpeg("img_0001.jpg", await jpeg(320, 240)),
    ]);
    await expect(page.getByTestId("progress")).toHaveText("1 de 1");
    await expect(notSent(page).getByRole("listitem")).toHaveText([
      "IMG_0001.JPG — Outra foto com este nome já está no trabalho",
    ]);
    expect((await photos(job)).map((p) => p.file_name)).toEqual([
      "IMG_0001.JPG",
      "img_0001.jpg",
    ]);
  });

  test("trabalho com 1000 fotos lista Limite de 1000 fotos por trabalho", async ({
    page,
    context,
  }) => {
    const { job } = await openJob(page, context, "mil", async (_o, j) => {
      await query(
        `insert into photo (job_id, file_name, byte_size, status)
         select $1, 'F_' || lpad(n::text, 4, '0') || '.JPG', 10, 'failed' from generate_series(1, 1000) as n`,
        [j],
      );
    });
    await selectPhotos(page, [asJpeg("NOVA.JPG", await jpeg())]);
    await expect(notSent(page).getByRole("listitem")).toHaveText([
      "NOVA.JPG — Limite de 1000 fotos por trabalho",
    ]);
    expect(
      await query(
        "select id from photo where job_id = $1 and file_name = 'NOVA.JPG'",
        [job],
      ),
    ).toEqual([]);
  });

  test("PUT que falha deixa a foto em uploading e lista Falha de rede", async ({
    page,
    context,
  }) => {
    const { job } = await openJob(page, context, "put-falha");
    // the first PUT answers 500, the second never reaches the bucket
    let failedOnce = false;
    await page.route(S3, async (route) => {
      if (route.request().method() !== "PUT") return route.continue();
      if (!failedOnce) {
        failedOnce = true;
        return route.fulfill({
          status: 500,
          headers: { "Access-Control-Allow-Origin": APP_ORIGIN },
          body: "erro",
        });
      }
      return route.abort("failed");
    });
    await selectPhotos(page, [
      asJpeg("IMG_0001.JPG", await jpeg()),
      asJpeg("IMG_0002.JPG", await jpeg()),
    ]);
    await expect(page.getByTestId("progress")).toHaveText("2 de 2");
    await expect(notSent(page).getByRole("listitem")).toHaveText([
      /^IMG_000[12]\.JPG — Falha de rede$/,
      /^IMG_000[12]\.JPG — Falha de rede$/,
    ]);
    expect((await photos(job)).map((p) => p.status)).toEqual([
      "uploading",
      "uploading",
    ]);
    for (const name of ["IMG_0001.JPG", "IMG_0002.JPG"])
      await expect(card(page, name)).toContainText("Envio não terminou");
  });

  test("no fim do lote some o aviso e ficam a barra cheia e Não enviados", async ({
    page,
    context,
  }) => {
    await openJob(page, context, "fim");
    const gate = await holdUploads(page);
    await selectPhotos(page, [
      asJpeg("IMG_0001.JPG", await jpeg()),
      { name: "IMG_0002.HEIC", mimeType: "image/heic", buffer: heic() },
    ]);
    const warning = page.getByText("Mantenha esta página aberta até terminar");
    await expect(warning).toBeVisible();
    await expect.poll(() => gate.held.length).toBe(1);
    await gate.release();
    await expect(page.getByTestId("progress")).toHaveText("1 de 1");
    await expect(warning).toBeHidden();
    await expect(notSent(page).getByRole("listitem")).toHaveText([
      "IMG_0002.HEIC — Exporte em JPEG",
    ]);
    // still there a while later, after the page refreshed its data
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("progress")).toHaveText("1 de 1");
    await expect(notSent(page)).toBeVisible();
  });
});

test.describe("página do trabalho", () => {
  test("foto em uploading mostra Envio não terminou com Apagar", async ({
    page,
    context,
  }) => {
    await openJob(page, context, "parada", async (_o, j) => {
      await addPhoto(j, "IMG_0416.JPG", "uploading");
    });
    const stalled = card(page, "IMG_0416.JPG");
    await expect(stalled).toContainText(
      "Envio não terminou — selecione a pasta de novo",
    );
    await expect(stalled.getByRole("button", { name: "Apagar" })).toBeVisible();
  });

  test("a grade segue a ordem natural ao carregar e durante o lote", async ({
    page,
    context,
  }) => {
    await openJob(page, context, "ordem", async (o, j) => {
      await readyPhoto(o, j, "IMG_10.JPG", await jpeg());
      await readyPhoto(o, j, "IMG_2.JPG", await jpeg());
    });
    const names = () =>
      page
        .getByTestId("photo-card")
        .evaluateAll((cards) => cards.map((c) => c.getAttribute("data-name")));
    expect(await names()).toEqual(["IMG_2.JPG", "IMG_10.JPG"]);
    const gate = await holdUploads(page);
    await selectPhotos(page, [
      asJpeg("img_3.jpg", await jpeg()),
      asJpeg("IMG_0409.JPG", await jpeg()),
      asJpeg("IMG_0408.JPG", await jpeg()),
    ]);
    await expect(card(page, "img_3.jpg")).toContainText("Enviando");
    expect(await names()).toEqual([
      "IMG_2.JPG",
      "img_3.jpg",
      "IMG_10.JPG",
      "IMG_0408.JPG",
      "IMG_0409.JPG",
    ]);
    await gate.release();
    await expect(page.getByTestId("progress")).toHaveText("3 de 3");
    await page.reload();
    expect(await names()).toEqual([
      "IMG_2.JPG",
      "img_3.jpg",
      "IMG_10.JPG",
      "IMG_0408.JPG",
      "IMG_0409.JPG",
    ]);
  });

  test("linha do pacote conta as enviadas fora do lote", async ({
    page,
    context,
  }) => {
    const { job } = await openJob(page, context, "contagem");
    const line = page.getByTestId("package-line");
    await expect(line).toHaveText("Pacote: 30 fotos");
    const gate = await holdUploads(page);
    await selectPhotos(page, [asJpeg("IMG_0001.JPG", await jpeg())]);
    await expect(page.getByTestId("progress")).toHaveText("0 de 1");
    await expect(line).toHaveText("Pacote: 30 fotos");
    await gate.release();
    await expect(line).toHaveText("Pacote: 30 fotos · 1 enviada");
    await addPhoto(job, "IMG_0002.JPG", "failed");
    await addPhoto(job, "IMG_0003.JPG", "uploading");
    await page.reload();
    await expect(line).toHaveText("Pacote: 30 fotos · 3 enviadas");
  });

  test("com fotos a faixa compacta mantém Selecionar fotos e Selecionar pasta", async ({
    page,
    context,
  }) => {
    const { job } = await openJob(page, context, "faixa", async (o, j) => {
      await readyPhoto(o, j, "IMG_0001.JPG", await jpeg());
    });
    await expect(page.getByText("Nenhuma foto ainda.")).toHaveCount(0);
    const strip = page.getByRole("region", { name: "Envio de fotografias" });
    const grid = page.getByRole("region", { name: "Fotografias do trabalho" });
    const stripBox = await strip.boundingBox();
    const gridBox = await grid.boundingBox();
    expect(stripBox?.y ?? 0).toBeLessThan(gridBox?.y ?? 0);
    // the strip, not the big area of the empty job
    await expect(
      page.getByRole("heading", {
        name: "Arraste as fotos ou selecione a pasta",
      }),
    ).toHaveCount(0);
    await expect(strip.getByText("Selecionar pasta")).toBeVisible();
    await selectPhotos(page, [asJpeg("IMG_0002.JPG", await jpeg())]);
    await expect(card(page, "IMG_0002.JPG").getByRole("img")).toBeVisible();
    expect((await photos(job)).length).toBe(2);
  });

  test("prévia que falha mostra Prévia falhou com Apagar", async ({
    page,
    context,
  }) => {
    const { job } = await openJob(page, context, "previa-falha");
    // JPEG bytes at the start, nothing decodable after them
    const broken = Buffer.alloc(4000, 0x22);
    broken.set([0xff, 0xd8, 0xff, 0xe0]);
    await selectPhotos(page, [asJpeg("IMG_0413.JPG", broken)]);
    const failed = card(page, "IMG_0413.JPG");
    await expect(failed).toContainText("Prévia falhou");
    await expect(failed.getByRole("button", { name: "Apagar" })).toBeVisible();
    expect((await photos(job)).map((p) => p.status)).toEqual(["failed"]);
  });

  test("cartões ready usam a URL de leitura da prévia e nada aponta para o original", async ({
    page,
    context,
  }) => {
    const bodies: string[] = [];
    page.on("response", async (response) => {
      const url = new URL(response.url());
      if (
        response.request().method() === "POST" &&
        url.pathname.includes("/photos")
      )
        bodies.push(await response.text().catch(() => ""));
    });
    const { owner, job } = await openJob(
      page,
      context,
      "sem-original",
      async (o, j) => {
        await readyPhoto(o, j, "IMG_0001.JPG", await jpeg());
      },
    );
    await selectPhotos(page, [asJpeg("IMG_0002.JPG", await jpeg())]);
    await expect(card(page, "IMG_0002.JPG").getByRole("img")).toBeVisible();
    await page.reload();
    for (const name of ["IMG_0001.JPG", "IMG_0002.JPG"]) {
      const src = await card(page, name).getByRole("img").getAttribute("src");
      const url = new URL(src ?? "");
      expect(url.origin).toBe(R2_ENV.R2_ENDPOINT);
      expect(url.pathname).toMatch(
        new RegExp(
          `^/${R2_ENV.R2_BUCKET}/${jobPrefix(owner, job)}photos/[0-9a-f-]+/preview\\.jpg$`,
        ),
      );
      expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
      await expect
        .poll(() =>
          card(page, name)
            .getByRole("img")
            .evaluate((img: HTMLImageElement) => img.naturalWidth),
        )
        .toBeGreaterThan(0);
    }
    expect(await page.content()).not.toContain("/original");
    expect(bodies.length).toBe(2);
    const [registerBody, previewBody] = bodies;
    const { uploadUrl, ...rest } = JSON.parse(registerBody);
    expect(new URL(uploadUrl).pathname).toMatch(/\/original$/);
    expect(JSON.stringify(rest)).not.toContain("original");
    expect(previewBody).not.toContain("original");
  });
});

test.describe("apagar foto", () => {
  test("Apagar em cada cartão abre a caixa e Apagar foto tira o cartão e os objetos", async ({
    browser,
  }) => {
    const account = await createAccount("apagar-foto");
    const job = await createJob(account.id);
    const ready = await readyPhoto(account.id, job, "pronta.jpg", await jpeg());
    const failed = await addPhoto(job, "falhou.jpg", "failed");
    const stalled = await addPhoto(job, "parada.jpg", "uploading");
    for (const id of [failed, stalled])
      await putObject(
        `${jobPrefix(account.id, job)}photos/${id}/original`,
        await jpeg(),
      );
    await addPhoto(job, "fica.jpg", "failed");

    const { page, context } = await pageWithoutScripts(browser, account);
    await page.goto(`/dashboard/jobs/${job}`);
    const line = page.getByTestId("package-line");
    await expect(line).toHaveText("Pacote: 30 fotos · 4 enviadas");

    // Cancelar changes nothing
    await card(page, "pronta.jpg")
      .getByRole("button", { name: "Apagar" })
      .click();
    const box = card(page, "pronta.jpg").getByRole("dialog");
    await expect(box.getByRole("heading")).toHaveText("Apagar esta foto?");
    await expect(box).toContainText("A foto e a prévia serão apagadas.");
    await box.getByRole("button", { name: "Cancelar" }).click();
    await expect(box).toBeHidden();
    expect((await photos(job)).length).toBe(4);

    let left = 4;
    for (const [name, id] of [
      ["pronta.jpg", ready],
      ["falhou.jpg", failed],
      ["parada.jpg", stalled],
    ]) {
      await card(page, name).getByRole("button", { name: "Apagar" }).click();
      const response = page.waitForResponse(
        (r) =>
          r.request().method() === "POST" &&
          new URL(r.url()).pathname === `/dashboard/jobs/${job}`,
      );
      await card(page, name)
        .getByRole("dialog")
        .getByRole("button", { name: "Apagar foto" })
        .click();
      const answer = await response;
      expect(answer.status(), name).toBe(303);
      expect(locationPath(answer), name).toBe(`/dashboard/jobs/${job}`);
      left -= 1;
      await expect(card(page, name)).toHaveCount(0);
      await expect(line).toHaveText(
        `Pacote: 30 fotos · ${left === 1 ? "1 enviada" : `${left} enviadas`}`,
      );
      expect(
        await keysUnder(`${jobPrefix(account.id, job)}photos/${id}/`),
        name,
      ).toEqual([]);
      expect(await query("select id from photo where id = $1", [id])).toEqual(
        [],
      );
    }
    await context.close();
  });

  test("falha do armazenamento mantém a caixa com a faixa", async ({
    page,
    context,
  }) => {
    const { owner, job } = await openJob(
      page,
      context,
      "apagar-foto-falha",
      async (o, j) => {
        await readyPhoto(o, j, "IMG_0001.JPG", await jpeg());
      },
    );
    const [row] = await photos(job);
    await failDeletes(`${jobPrefix(owner, job)}photos/${row.id}/preview.jpg`);
    try {
      await card(page, "IMG_0001.JPG")
        .getByRole("button", { name: "Apagar" })
        .click();
      const box = card(page, "IMG_0001.JPG").getByRole("dialog");
      await box.getByRole("button", { name: "Apagar foto" }).click();
      await expect(box.getByRole("alert")).toHaveText(
        "Não foi possível apagar agora. Tente de novo.",
      );
      await expect(box.getByRole("heading")).toHaveText("Apagar esta foto?");
      expect((await photos(job)).map((p) => p.id)).toEqual([row.id]);
    } finally {
      await clearFaults();
    }
  });
});

test.describe("api", () => {
  test("registro recusa corpo que não é o JSON com 400 e campos fora da regra com 422", async ({
    context,
  }) => {
    const account = await createAccount("api-registro");
    const job = await createJob(account.id);
    await logInAs(context, account);
    const post = (data: unknown, raw?: string) =>
      context.request.post(`${BASE_URL}/dashboard/jobs/${job}/photos`, {
        ...(raw === undefined
          ? { data }
          : { data: raw, headers: { "Content-Type": "application/json" } }),
        maxRedirects: 0,
      });
    const jpegBody = {
      fileName: "a.jpg",
      byteSize: 10,
      contentType: "image/jpeg",
    };
    for (const [body, raw, status, error] of [
      [undefined, "{não é json", 400, "invalid_request"],
      [{ fileName: "a.jpg" }, undefined, 400, "invalid_request"],
      [
        { ...jpegBody, contentType: "image/heic" },
        undefined,
        422,
        "unsupported_type",
      ],
      [{ ...jpegBody, byteSize: 0 }, undefined, 422, "too_large"],
      [{ ...jpegBody, byteSize: 52_428_801 }, undefined, 422, "too_large"],
      [{ ...jpegBody, fileName: "" }, undefined, 422, "invalid_name"],
      [{ ...jpegBody, fileName: "x/a.jpg" }, undefined, 422, "invalid_name"],
    ] as const) {
      const response = await post(body, raw);
      expect(response.status(), JSON.stringify(body ?? raw)).toBe(status);
      expect(await response.json()).toEqual({ error });
    }
    expect(await photos(job)).toEqual([]);
    const ok = await post({ ...jpegBody, byteSize: 52_428_800 });
    expect(ok.status()).toBe(201);
  });

  test("prévia sem o original responde 409 original_missing", async ({
    context,
  }) => {
    const account = await createAccount("api-previa");
    const job = await createJob(account.id);
    await logInAs(context, account);
    const registered = await context.request.post(
      `${BASE_URL}/dashboard/jobs/${job}/photos`,
      { data: { fileName: "a.jpg", byteSize: 10, contentType: "image/jpeg" } },
    );
    const { photoId } = await registered.json();
    const response = await context.request.post(
      `${BASE_URL}/dashboard/jobs/${job}/photos/${photoId}/preview`,
    );
    expect(response.status()).toBe(409);
    expect(await response.json()).toEqual({ error: "original_missing" });
    expect((await photos(job)).map((p) => p.status)).toEqual(["uploading"]);
  });
});

test.describe("regras do lote", () => {
  test("no máximo 3 arquivos ficam em voo ao mesmo tempo", async ({
    page,
    context,
  }) => {
    const { job } = await openJob(page, context, "em-voo");
    let registered = 0;
    page.on("response", (response) => {
      if (
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === `/dashboard/jobs/${job}/photos`
      )
        registered += 1;
    });
    const gate = await holdUploads(page);
    const files = [];
    for (const n of [1, 2, 3, 4, 5])
      files.push(asJpeg(`IMG_000${n}.JPG`, await jpeg()));
    await selectPhotos(page, files);
    await expect.poll(() => gate.held.length).toBe(3);
    // the other two wait for a place: nothing more is registered while three are held
    await page.waitForTimeout(800);
    expect(registered).toBe(3);
    expect(gate.held.length).toBe(3);
    await gate.release();
    await expect(page.getByTestId("progress")).toHaveText("5 de 5");
    expect(registered).toBe(5);
  });

  test("sair no meio do lote pede confirmação e depois do lote não", async ({
    page,
    context,
  }) => {
    await openJob(page, context, "sair");
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.type());
      void dialog.dismiss();
    });
    const gate = await holdUploads(page);
    await selectPhotos(page, [asJpeg("IMG_0001.JPG", await jpeg())]);
    await expect.poll(() => gate.held.length).toBe(1);
    await page.close({ runBeforeUnload: true });
    await expect.poll(() => dialogs).toEqual(["beforeunload"]);
    // dismissed: the page stays, and the batch ends
    await gate.release();
    await expect(page.getByTestId("progress")).toHaveText("1 de 1");
    // with no batch running, the page closes with no question
    await page.close({ runBeforeUnload: true });
    await expect.poll(() => page.isClosed()).toBe(true);
    expect(dialogs).toEqual(["beforeunload"]);
  });

  test("sessão vencida no meio do lote leva ao login", async ({
    page,
    context,
  }) => {
    const account = await createAccount("vencida");
    const job = await createJob(account.id);
    await logInAs(context, account);
    await page.goto(`/dashboard/jobs/${job}`);
    // a password change elsewhere: this cookie's version is no longer the account's
    await query(
      "update photographer set session_version = session_version + 1 where id = $1",
      [account.id],
    );
    await selectPhotos(page, [asJpeg("IMG_0001.JPG", await jpeg())]);
    await expect(page).toHaveURL(`${BASE_URL}/login`);
    expect(await photos(job)).toEqual([]);
  });

  test("o mesmo nome duas vezes no lote segue a AD-040 contra o primeiro", async ({
    page,
    context,
  }) => {
    const { job } = await openJob(page, context, "repetido");
    const dir = mkdtempSync(join(tmpdir(), "leafen-repetido-"));
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
    const same = await jpeg(64, 48);
    for (const sub of ["a", "b", "c", "d"]) mkdirSync(join(dir, sub));
    writeFileSync(join(dir, "a", "IMG_0001.JPG"), same);
    writeFileSync(join(dir, "b", "IMG_0001.JPG"), same);
    writeFileSync(join(dir, "c", "IMG_0002.JPG"), await jpeg(64, 48));
    writeFileSync(join(dir, "d", "IMG_0002.JPG"), await jpeg(640, 480));
    // the files of a folder with subfolders, in a known order: the first of each name decides
    const first = join(dir, "c", "IMG_0002.JPG");
    const chooser = page.waitForEvent("filechooser");
    await page.getByText("Selecionar fotos", { exact: true }).click();
    await (await chooser).setFiles([
      join(dir, "a", "IMG_0001.JPG"),
      join(dir, "b", "IMG_0001.JPG"),
      first,
      join(dir, "d", "IMG_0002.JPG"),
    ]);
    await expect(page.getByTestId("progress")).toHaveText("2 de 2");
    await expect(page.getByText("1 já estavam no trabalho")).toBeVisible();
    await expect(notSent(page).getByRole("listitem")).toHaveText([
      "IMG_0002.JPG — Outra foto com este nome já está no trabalho",
    ]);
    expect((await photos(job)).map((p) => [p.file_name, p.status])).toEqual([
      ["IMG_0001.JPG", "ready"],
      ["IMG_0002.JPG", "ready"],
    ]);
    const [kept] = await query<{ byte_size: string }>(
      "select byte_size from photo where job_id = $1 and file_name = 'IMG_0002.JPG'",
      [job],
    );
    expect(Number(kept.byte_size)).toBe(statSync(first).size);
    expect(Number(kept.byte_size)).not.toBe(
      statSync(join(dir, "d", "IMG_0002.JPG")).size,
    );
  });
});
