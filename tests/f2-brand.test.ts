import { describe, expect, it } from "vitest";
import { type AccountContext, signUp } from "../lib/account.ts";
import { Attempts } from "../lib/attempts.ts";
import { getBrand, getLogo, saveBrand } from "../lib/brand.ts";
import { freshDb, rows } from "./f2-db.ts";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Bytes that start with the PNG signature, `size` long, filled with `fill`. */
function png(size: number, fill = 7): Uint8Array {
  const bytes = new Uint8Array(size).fill(fill);
  bytes.set(PNG_SIGNATURE);
  return bytes;
}

function jpeg(size: number): Uint8Array {
  const bytes = new Uint8Array(size).fill(3);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes;
}

const LOGO_ERROR = {
  ok: false,
  fieldErrors: { logo: "Envie um PNG de até 2 MB." },
};

async function setup() {
  const { db, client } = await freshDb();
  const context: AccountContext = {
    db,
    attempts: new Attempts(),
    invites: "ana@example.com:ANA000000000,bia@example.com:BIA000000000",
    ip: "203.0.113.7",
  };
  const ana = await signUp(context, {
    businessName: "Estúdio Ana",
    email: "ana@example.com",
    code: "ANA000000000",
    password: "senha-da-ana-1",
  });
  const bia = await signUp(context, {
    businessName: "Estúdio Bia",
    email: "bia@example.com",
    code: "BIA000000000",
    password: "senha-da-bia-1",
  });
  if (!ana.ok || !bia.ok) throw new Error("setup");
  const logoRow = (id: string) =>
    rows<{ content: Uint8Array; updated_at: Date }>(
      client,
      "select content, updated_at from photographer_logo where photographer_id = $1",
      [id],
    );
  return {
    db,
    client,
    ana: ana.photographerId,
    bia: bia.photographerId,
    logoRow,
  };
}

describe("marca", () => {
  it("PNG de 2097152 bytes substitui o logo e atualiza updated_at", async () => {
    const { db, ana, logoRow } = await setup();
    expect(
      await saveBrand(db, ana, {
        businessName: "Estúdio Ana",
        logo: png(1000, 1),
      }),
    ).toEqual({ ok: true });
    const [first] = await logoRow(ana);

    const before = new Date();
    const big = png(2_097_152, 2);
    expect(
      await saveBrand(db, ana, { businessName: "Estúdio Ana", logo: big }),
    ).toEqual({ ok: true });
    const after = new Date();
    const [second] = await logoRow(ana);

    expect(second.content.length).toBe(2_097_152);
    expect(Buffer.from(second.content).equals(Buffer.from(big))).toBe(true);
    expect(second.updated_at.getTime()).toBeGreaterThan(
      first.updated_at.getTime(),
    );
    expect(second.updated_at.getTime()).toBeGreaterThanOrEqual(
      before.getTime() - 1000,
    );
    expect(second.updated_at.getTime()).toBeLessThanOrEqual(
      after.getTime() + 1000,
    );
    expect((await getBrand(db, ana))?.logoVersion).toBeDefined();
  });

  it("JPEG com nome .png é recusado e nada muda", async () => {
    const { db, ana, logoRow } = await setup();
    await saveBrand(db, ana, { businessName: "Estúdio Ana", logo: png(500) });
    const [before] = await logoRow(ana);
    // the module never sees the file name: a JPEG named logo.png reaches it as JPEG bytes
    expect(
      await saveBrand(db, ana, { businessName: "Nome Novo", logo: jpeg(500) }),
    ).toEqual(LOGO_ERROR);
    expect(await logoRow(ana)).toEqual([before]);
    expect((await getBrand(db, ana))?.businessName).toBe("Estúdio Ana");
  });

  it("2097153 bytes são recusados e nada muda", async () => {
    const { db, ana, logoRow } = await setup();
    await saveBrand(db, ana, { businessName: "Estúdio Ana", logo: png(500) });
    const [before] = await logoRow(ana);
    expect(
      await saveBrand(db, ana, {
        businessName: "Nome Novo",
        logo: png(2_097_153),
      }),
    ).toEqual(LOGO_ERROR);
    expect(await logoRow(ana)).toEqual([before]);
    expect((await getBrand(db, ana))?.businessName).toBe("Estúdio Ana");
  });

  it("PNG com nome .jpg é aceito", async () => {
    const { db, ana, logoRow } = await setup();
    // a PNG named logo.jpg reaches the module as PNG bytes
    const logo = png(800, 9);
    expect(
      await saveBrand(db, ana, { businessName: "Estúdio Ana", logo }),
    ).toEqual({ ok: true });
    const [saved] = await logoRow(ana);
    expect(Buffer.from(saved.content).equals(Buffer.from(logo))).toBe(true);
  });

  it("nome salvo sem os espaços das pontas e sem arquivo o logo fica", async () => {
    const { db, ana, logoRow } = await setup();
    await saveBrand(db, ana, { businessName: "Estúdio Ana", logo: png(500) });
    const [before] = await logoRow(ana);
    expect(
      await saveBrand(db, ana, {
        businessName: "  Ana Fotografia  ",
        logo: undefined,
      }),
    ).toEqual({ ok: true });
    expect((await getBrand(db, ana))?.businessName).toBe("Ana Fotografia");
    expect(await logoRow(ana)).toEqual([before]);
    expect(
      await saveBrand(db, ana, {
        businessName: "n".repeat(80),
        logo: undefined,
      }),
    ).toEqual({ ok: true });
    expect((await getBrand(db, ana))?.businessName).toBe("n".repeat(80));
  });

  it("nome vazio ou com 81 caracteres não muda nada", async () => {
    const { db, ana, logoRow } = await setup();
    for (const businessName of ["", "   ", "n".repeat(81)]) {
      expect(
        await saveBrand(db, ana, { businessName, logo: png(500) }),
        businessName,
      ).toEqual({
        ok: false,
        fieldErrors: {
          businessName: "Informe o nome comercial, com até 80 caracteres.",
        },
      });
    }
    expect((await getBrand(db, ana))?.businessName).toBe("Estúdio Ana");
    expect(await logoRow(ana)).toEqual([]);
  });

  it("a marca de A não lê nem muda a de B", async () => {
    const { db, ana, bia, logoRow } = await setup();
    const biaLogo = png(600, 4);
    await saveBrand(db, bia, { businessName: "Estúdio Bia", logo: biaLogo });

    await saveBrand(db, ana, { businessName: "Só da Ana", logo: png(700, 5) });

    expect(await getBrand(db, ana)).toMatchObject({
      businessName: "Só da Ana",
    });
    expect(await getBrand(db, bia)).toMatchObject({
      businessName: "Estúdio Bia",
    });
    const [biaRow] = await logoRow(bia);
    expect(Buffer.from(biaRow.content).equals(Buffer.from(biaLogo))).toBe(true);
    const anaLogo = await getLogo(db, ana);
    expect(
      Buffer.from(anaLogo?.content ?? []).equals(Buffer.from(png(700, 5))),
    ).toBe(true);
  });
});
