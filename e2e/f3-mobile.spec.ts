import { expect, type Page, test } from "@playwright/test";
import { formatJobDate } from "../lib/upload-rules.ts";
import { createAccount, logInAs } from "./f2-helpers.ts";
import {
  addPhoto,
  asJpeg,
  clearFaults,
  createJob,
  failDeletes,
  heic,
  jobPrefix,
  jpeg,
  readyPhoto,
  selectPhotos,
} from "./f3-helpers.ts";

// The project runs at 360 px (playwright.config.ts).

async function fitsAt360(page: Page, label: string) {
  expect(page.viewportSize()?.width, label).toBe(360);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, label).toBeLessThanOrEqual(0);
}

/** Each text is on screen and inside the 360 px column. */
async function shows(page: Page, label: string, texts: Array<string | RegExp>) {
  for (const text of texts) {
    const target = page.getByText(text).first();
    await expect(target, `${label}: ${text}`).toBeVisible();
    const box = await target.boundingBox();
    expect(box, `${label}: ${text}`).not.toBeNull();
    expect(
      (box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= 361,
      `${label}: ${text}`,
    ).toBe(true);
  }
}

test.describe("360 px", () => {
  test("lista, novo trabalho e editar cabem sem rolar na horizontal", async ({
    page,
    context,
  }) => {
    const account = await createAccount("mobile-lista", {
      businessName: "Helena Viana Fotografia",
    });
    await logInAs(context, account);
    await page.goto("/dashboard");
    await fitsAt360(page, "lista vazia");
    await shows(page, "lista vazia", [
      "Trabalhos",
      "Nenhum trabalho ainda",
      "Crie o primeiro trabalho para organizar as fotografias e enviar a galeria ao seu cliente.",
      "Criar trabalho",
      "Marca",
      "Senha",
      "Sair",
    ]);

    const job = await createJob(account.id, {
      clientName: "Família Monteiro",
      packageSize: 30,
    });
    await addPhoto(job, "a.jpg", "failed");
    await page.goto("/dashboard");
    await fitsAt360(page, "lista");
    await shows(page, "lista", [
      "Família Monteiro",
      "Rascunho",
      "Pacote: 30 fotos",
      /^1 foto$/,
      formatJobDate(new Date()),
      "Criar trabalho",
    ]);

    await page.goto("/dashboard/jobs/new");
    await fitsAt360(page, "novo");
    await shows(page, "novo", [
      "Voltar para trabalhos",
      "Novo trabalho",
      "Nome do cliente",
      "E-mail do cliente",
      "Tamanho do pacote (fotos incluídas)",
      "Cancelar",
    ]);
    await page.getByLabel("Tamanho do pacote (fotos incluídas)").fill("0");
    await page.getByRole("button", { name: "Criar trabalho" }).click();
    await expect(
      page.getByText("Informe um número de 1 a 1000."),
    ).toBeVisible();
    await fitsAt360(page, "novo com erro");
    await shows(page, "novo com erro", [
      "Informe um número de 1 a 1000.",
      "Informe o nome do cliente, com até 80 caracteres.",
      "Informe um e-mail válido.",
    ]);

    await page.goto(`/dashboard/jobs/${job}/edit`);
    await fitsAt360(page, "editar");
    await shows(page, "editar", [
      "Voltar para trabalhos",
      "Editar trabalho",
      "Nome do cliente",
      "E-mail do cliente",
      "Tamanho do pacote (fotos incluídas)",
      "Salvar",
      "Cancelar",
      "Apagar trabalho",
    ]);
  });

  test("página do trabalho vazia, no lote e com as caixas cabe sem rolar na horizontal", async ({
    page,
    context,
  }) => {
    const account = await createAccount("mobile-trabalho");
    const job = await createJob(account.id, {
      clientName: "Clara Mendes",
      packageSize: 30,
    });
    await logInAs(context, account);
    await page.goto(`/dashboard/jobs/${job}`);
    await fitsAt360(page, "vazio");
    await shows(page, "vazio", [
      "Voltar para trabalhos",
      "Rascunho",
      "Pacote: 30 fotos",
      "Clara Mendes",
      "Editar",
      "Arraste as fotos ou selecione a pasta",
      "Selecionar fotos",
      "Selecionar pasta",
      "JPEG ou PNG, até 50 MB cada",
      "Nenhuma foto ainda.",
    ]);

    await readyPhoto(account.id, job, "IMG_0408.JPG", await jpeg());
    await addPhoto(job, "IMG_0413.JPG", "failed");
    await addPhoto(job, "IMG_0416.JPG", "uploading");
    await page.reload();
    let open = false;
    const held: Array<() => Promise<void>> = [];
    await page.route("http://127.0.0.1:9100/**", async (route) => {
      if (route.request().method() !== "PUT" || open) return route.continue();
      held.push(() => route.continue());
    });
    await selectPhotos(page, [
      asJpeg("IMG_0417.JPG", await jpeg()),
      { name: "IMG_0412.HEIC", mimeType: "image/heic", buffer: heic() },
    ]);
    await expect(
      page.getByText("Mantenha esta página aberta até terminar"),
    ).toBeVisible();
    await fitsAt360(page, "no lote");
    await shows(page, "no lote", [
      "Mantenha esta página aberta até terminar",
      "0 de 1",
      "Prévia falhou",
      "Envio não terminou — selecione a pasta de novo",
      "Enviando",
      "Não enviados (1)",
      "IMG_0412.HEIC — Exporte em JPEG",
      "IMG_0408.JPG",
      "Editar",
      "Voltar para trabalhos",
    ]);
    await expect.poll(() => held.length).toBe(1);
    open = true;
    for (const release of held.splice(0)) await release();
    await expect(page.getByText("1 de 1")).toBeVisible();

    await failDeletes(jobPrefix(account.id, job));
    try {
      const photoCard = page.locator('[data-name="IMG_0408.JPG"]');
      await photoCard.getByRole("button", { name: "Apagar" }).click();
      await photoCard
        .getByRole("dialog")
        .getByRole("button", { name: "Apagar foto" })
        .click();
      await expect(
        photoCard.getByRole("dialog").getByRole("alert"),
      ).toBeVisible();
      await fitsAt360(page, "caixa da foto");
      await shows(page, "caixa da foto", [
        "Não foi possível apagar agora. Tente de novo.",
        "Apagar esta foto?",
        "A foto e a prévia serão apagadas.",
        "Apagar foto",
      ]);
      await expect(
        photoCard.getByRole("dialog").getByRole("button", { name: "Cancelar" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");

      await page.goto(`/dashboard/jobs/${job}/edit`);
      await page.getByRole("button", { name: "Apagar trabalho" }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Apagar trabalho" })
        .click();
      await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
    } finally {
      await clearFaults();
    }

    await fitsAt360(page, "caixa do trabalho");
    await shows(page, "caixa do trabalho", [
      "Não foi possível apagar agora. Tente de novo.",
      "Apagar o trabalho de Clara Mendes?",
      "As 4 fotos serão apagadas. Isso não pode ser desfeito.",
    ]);
    await expect(
      page.getByRole("dialog").getByRole("button", { name: "Apagar trabalho" }),
    ).toBeVisible();
    await expect(
      page.getByRole("dialog").getByRole("button", { name: "Cancelar" }),
    ).toBeVisible();
  });
});
