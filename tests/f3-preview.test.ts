import type { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../lib/db/client.ts";
import { createJob } from "../lib/jobs.ts";
import { registerPhoto } from "../lib/photos.ts";
import { makePreview, requestPreview } from "../lib/preview.ts";
import type { Storage } from "../lib/storage.ts";
import type { Substitute } from "../scripts/s3-substitute-lib.ts";
import { freshDb, rows } from "./f2-db.ts";
import { testStorage } from "./f3-env.ts";

let db: Db;
let client: PGlite;
let storage: Storage;
let substitute: Substitute;
let owner: string;
let jobId: string;

beforeAll(async () => {
  ({ substitute, storage } = await testStorage());
});
afterAll(() => substitute.close());
beforeEach(async () => {
  ({ db, client } = await freshDb());
  substitute.objects.clear();
  const [row] = await rows<{ id: string }>(
    client,
    "insert into photographer (email, password_hash, business_name) values ('dona@example.com', 'x', 'Estúdio Viana') returning id",
  );
  owner = row.id;
  const job = await createJob(db, owner, {
    clientName: "Clara",
    clientEmail: "clara@example.com",
    packageSize: "30",
  });
  if (!job.ok) throw new Error("job");
  jobId = job.id;
});

const GREY = 128;

function photoOf(
  width: number,
  height: number,
  colour = { r: GREY, g: GREY, b: GREY },
) {
  return sharp({ create: { width, height, channels: 3, background: colour } });
}

/** Registers `name`, puts `bytes` at its original key, and asks for its preview. */
async function upload(name: string, bytes: Uint8Array) {
  const answer = await registerPhoto(db, storage, owner, jobId, {
    fileName: name,
    byteSize: Math.max(1, Math.min(bytes.length, 52_428_800)),
    contentType: "image/jpeg",
  });
  const photoId = answer.body.photoId as string;
  const base = `photographers/${owner}/jobs/${jobId}/photos/${photoId}/`;
  await storage.write(`${base}original`, bytes, "image/jpeg");
  return { photoId, base };
}

async function preview(photoId: string) {
  return requestPreview(db, storage, owner, jobId, photoId);
}

async function status(photoId: string) {
  const [row] = await rows<{ status: string }>(
    client,
    "select status from photo where id = $1",
    [photoId],
  );
  return row.status;
}

function stored(key: string): Buffer {
  const object = substitute.objects.get(key);
  if (!object) throw new Error(`no object at ${key}`);
  return object.body;
}

/** The box of the pixels that moved away from the plain grey, and how they moved. */
async function watermarkBox(jpeg: Buffer) {
  const { data, info } = await sharp(jpeg)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let left = info.width;
  let right = -1;
  let top = info.height;
  let bottom = -1;
  const moves = new Map<number, number>();
  let darkest = 255;
  let lightest = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const value = data[y * info.width + x];
      darkest = Math.min(darkest, value);
      lightest = Math.max(lightest, value);
      const move = Math.abs(value - GREY);
      if (move > 12) {
        moves.set(move, (moves.get(move) ?? 0) + 1);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  return {
    width: info.width,
    height: info.height,
    share: (right - left + 1) / info.width,
    heightShare: (bottom - top + 1) / info.height,
    /** The watermark darkened the grey (a black logo) rather than lightened it (white text). */
    darkened: GREY - darkest > lightest - GREY,
    centreX: (left + right) / 2 / info.width,
    centreY: (top + bottom) / 2 / info.height,
    /** The move most pixels of the watermark share: its opacity, apart from JPEG ringing. */
    typical: [...moves.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0,
  };
}

async function setLogo(png: Buffer) {
  await rows(
    client,
    "insert into photographer_logo (photographer_id, content, updated_at) values ($1, $2, now()) on conflict (photographer_id) do update set content = excluded.content, updated_at = now()",
    [owner, png],
  );
}

describe("prévia", () => {
  it("lado maior de até 1600 px sem ampliar", async () => {
    for (const [w, h, ew, eh] of [
      [6000, 4000, 1600, 1067],
      [1000, 800, 1000, 800],
    ]) {
      const { photoId, base } = await upload(
        `${w}x${h}.jpg`,
        await photoOf(w, h).jpeg().toBuffer(),
      );
      const answer = await preview(photoId);
      expect(answer.status).toBe(200);
      expect(answer.body.status).toBe("ready");
      const meta = await sharp(stored(`${base}preview.jpg`)).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(["jpeg", ew, eh]);
      expect(await status(photoId)).toBe("ready");
      const url = new URL(answer.body.previewUrl as string);
      expect(url.pathname).toBe(`/leafen-teste/${base}preview.jpg`);
      expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
      const fetched = await fetch(url);
      expect(fetched.status).toBe(200);
    }
  });

  it("orientação EXIF aplicada nos pixels e nenhum metadado na prévia", async () => {
    // 4000×3000 stored sideways: orientation 6 asks to turn it a quarter clockwise
    const original = await photoOf(4000, 3000)
      .composite([
        {
          input: {
            create: {
              width: 400,
              height: 3000,
              channels: 3,
              background: { r: 255, g: 0, b: 0 },
            },
          },
          left: 0,
          top: 0,
        },
      ])
      .jpeg()
      .withMetadata({ orientation: 6 })
      .withExif({
        IFD0: { Orientation: "6" },
        IFD3: {
          GPSLatitudeRef: "S",
          GPSLatitude: "23/1 33/1 0/1",
          GPSLongitudeRef: "W",
          GPSLongitude: "46/1 38/1 0/1",
        },
      })
      .toBuffer();
    const before = await sharp(original).metadata();
    expect(before.orientation).toBe(6);
    expect(before.exif).toBeDefined();

    const { photoId, base } = await upload("girada.jpg", original);
    expect((await preview(photoId)).body.status).toBe("ready");
    const out = stored(`${base}preview.jpg`);
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height]).toEqual([1200, 1600]);
    expect(meta.orientation).toBeUndefined();
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(out.includes(Buffer.from("Exif\0\0"))).toBe(false);
    // the red band on the stored left edge is on top once turned clockwise
    const { data, info } = await sharp(out)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => {
      const i = (y * info.width + x) * info.channels;
      return [data[i], data[i + 1], data[i + 2]];
    };
    expect(at(600, 20)[0]).toBeGreaterThan(200);
    expect(at(600, 20)[1]).toBeLessThan(60);
    expect(at(20, 1580)[0]).toBeLessThan(160);
  });

  it("PNG com transparência vira JPEG e o original fica como chegou", async () => {
    const png = await sharp({
      create: {
        width: 2000,
        height: 1000,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    const { photoId, base } = await upload("transparente.png", png);
    expect((await preview(photoId)).body.status).toBe("ready");
    const out = stored(`${base}preview.jpg`);
    const meta = await sharp(out).metadata();
    expect([meta.format, meta.width, meta.height, meta.channels]).toEqual([
      "jpeg",
      1600,
      800,
      3,
    ]);
    // transparent reads as white, away from the centred watermark
    const { data } = await sharp(out)
      .extract({ left: 5, top: 5, width: 1, height: 1 })
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(Math.min(...data)).toBeGreaterThan(245);
    expect(stored(`${base}original`).equals(png)).toBe(true);
  });

  it("HEIC, JPEG cortado e objeto acima do limite falham sem prévia", async () => {
    const heic = Buffer.concat([
      Buffer.from([0, 0, 0, 0x18]),
      Buffer.from("ftypheic"),
      Buffer.alloc(200, 7),
    ]);
    const whole = await photoOf(1200, 900, { r: 30, g: 90, b: 160 })
      .jpeg()
      .toBuffer();
    const cut = whole.subarray(0, Math.floor(whole.length / 2));
    const huge = Buffer.alloc(52_428_801, 0x11);
    huge.set([0xff, 0xd8, 0xff, 0xe0]);
    for (const [name, bytes] of [
      ["IMG_0412.HEIC", heic],
      ["cortado.jpg", cut],
      ["enorme.jpg", huge],
    ] as const) {
      const { photoId, base } = await upload(name, bytes);
      expect(await preview(photoId), name).toEqual({
        status: 200,
        body: { status: "failed" },
      });
      expect(await status(photoId), name).toBe("failed");
      expect(substitute.objects.has(`${base}preview.jpg`), name).toBe(false);
      expect(stored(`${base}original`).length, name).toBe(bytes.length);
    }
  });

  it("sem o original responde original_missing e a foto fica em uploading", async () => {
    const answer = await registerPhoto(db, storage, owner, jobId, {
      fileName: "nunca-chegou.jpg",
      byteSize: 1000,
      contentType: "image/jpeg",
    });
    const photoId = answer.body.photoId as string;
    expect(await preview(photoId)).toEqual({
      status: 409,
      body: { error: "original_missing" },
    });
    expect(await status(photoId)).toBe("uploading");
  });

  it("pedir de novo não refaz e devolve o mesmo estado", async () => {
    const good = await upload(
      "boa.jpg",
      await photoOf(800, 600).jpeg().toBuffer(),
    );
    const first = await preview(good.photoId);
    const made = stored(`${good.base}preview.jpg`);
    // a fresh signature: the URL is signed again a second later
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const madeAt = substitute.objects.get(
      `${good.base}preview.jpg`,
    )?.lastModified;
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await preview(good.photoId);
    expect(second.body.status).toBe("ready");
    expect(second.body.previewUrl).toEqual(expect.any(String));
    expect(second.body.previewUrl).not.toBe(first.body.previewUrl);
    expect(
      substitute.objects.get(`${good.base}preview.jpg`)?.lastModified,
    ).toBe(madeAt);
    expect(stored(`${good.base}preview.jpg`).equals(made)).toBe(true);

    const bad = await upload("ruim.jpg", Buffer.from("texto que não é foto"));
    expect((await preview(bad.photoId)).body).toEqual({ status: "failed" });
    // the original is fixed afterwards: still failed, nothing made
    await storage.write(
      `${bad.base}original`,
      await photoOf(800, 600).jpeg().toBuffer(),
      "image/jpeg",
    );
    expect(await preview(bad.photoId)).toEqual({
      status: 200,
      body: { status: "failed" },
    });
    expect(substitute.objects.has(`${bad.base}preview.jpg`)).toBe(false);
  });

  it("trocar a marca não refaz a prévia pronta e a próxima usa a marca nova", async () => {
    const first = await upload(
      "a.jpg",
      await photoOf(1600, 1000).jpeg().toBuffer(),
    );
    await preview(first.photoId);
    const before = stored(`${first.base}preview.jpg`);
    const textOnly = await watermarkBox(before);

    // a new name alone reaches the next preview: a longer name is flatter at the same width
    await rows(
      client,
      "update photographer set business_name = 'Estúdio Viana Fotografia de Casamentos' where id = $1",
      [owner],
    );
    const renamed = await upload(
      "r.jpg",
      await photoOf(1600, 1000).jpeg().toBuffer(),
    );
    await preview(renamed.photoId);
    const longer = await watermarkBox(stored(`${renamed.base}preview.jpg`));
    expect(longer.darkened).toBe(false);
    expect(longer.heightShare).toBeLessThan(textOnly.heightShare * 0.7);
    expect(stored(`${first.base}preview.jpg`).equals(before)).toBe(true);

    await setLogo(
      await sharp({
        create: {
          width: 400,
          height: 100,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 1 },
        },
      })
        .png()
        .toBuffer(),
    );
    await rows(
      client,
      "update photographer set business_name = 'Outro Nome' where id = $1",
      [owner],
    );
    expect((await preview(first.photoId)).body.status).toBe("ready");
    expect(stored(`${first.base}preview.jpg`).equals(before)).toBe(true);

    const next = await upload(
      "b.jpg",
      await photoOf(1600, 1000).jpeg().toBuffer(),
    );
    await preview(next.photoId);
    const withLogo = await watermarkBox(stored(`${next.base}preview.jpg`));
    // the first had the name in white; the next has the solid black logo
    expect(textOnly.darkened).toBe(false);
    expect(withLogo.darkened).toBe(true);
    expect(withLogo.share).toBeCloseTo(0.35, 2);
  });
});

describe("marca d'água", () => {
  it("logo centrado com 35% da largura e 40% de opacidade", async () => {
    const logo = await sharp({
      create: {
        width: 300,
        height: 120,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    const out = await makePreview(await photoOf(1600, 1000).jpeg().toBuffer(), {
      businessName: "Estúdio Viana",
      logo,
    });
    const box = await watermarkBox(out);
    expect(box.share).toBeGreaterThanOrEqual(0.34);
    expect(box.share).toBeLessThanOrEqual(0.36);
    expect(box.centreX).toBeCloseTo(0.5, 1);
    expect(box.centreY).toBeCloseTo(0.5, 1);
    // black at 40% over grey 128 moves it by 51
    expect(Math.abs(box.typical - 51)).toBeLessThanOrEqual(4);
  });

  it("logo alto encolhe até caber em 80% da altura sem cortar", async () => {
    // 35% of 1600 is 560 px wide: a 1:4 logo would be 2240 px tall on a 1000 px photo
    const tall = await sharp({
      create: {
        width: 100,
        height: 400,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    const out = await makePreview(await photoOf(1600, 1000).jpeg().toBuffer(), {
      businessName: "Estúdio Viana",
      logo: tall,
    });
    const box = await watermarkBox(out);
    // the whole logo, 800 px tall (80%), and as wide as that height allows: 200 px
    expect(box.heightShare).toBeCloseTo(0.8, 2);
    expect(box.share).toBeCloseTo(200 / 1600, 2);
    expect(box.centreX).toBeCloseTo(0.5, 1);
    expect(box.centreY).toBeCloseTo(0.5, 1);
    expect(Math.abs(box.typical - 51)).toBeLessThanOrEqual(4);
  });

  it("sem logo o nome comercial centrado com 35% da largura e 40% de opacidade", async () => {
    const out = await makePreview(await photoOf(1600, 1000).jpeg().toBuffer(), {
      businessName: "Estúdio Viana",
      logo: undefined,
    });
    const box = await watermarkBox(out);
    expect(box.share).toBeGreaterThanOrEqual(0.32);
    expect(box.share).toBeLessThanOrEqual(0.38);
    expect(box.centreX).toBeCloseTo(0.5, 1);
    expect(box.centreY).toBeCloseTo(0.5, 1);
    // white at 40% over grey 128 moves it by 51 at the strokes' core
    expect(Math.abs(box.typical - 51)).toBeLessThanOrEqual(4);
  });

  it("nome com & e marcação é desenhado como digitado", async () => {
    const base = await photoOf(1600, 1000).jpeg().toBuffer();
    const render = (businessName: string) =>
      makePreview(base, { businessName, logo: undefined });
    for (const name of ["Beatriz & Lucas", "<b>Estúdio</b>", "a < b"]) {
      const box = await watermarkBox(await render(name));
      expect(box.share, name).toBeGreaterThan(0.3);
    }
    // drawn with its tags, the name is twice as long, so at the same width it is half as tall;
    // read as markup it would be a bold "Estúdio", as tall as the plain one
    const tagged = await watermarkBox(await render("<b>Estúdio</b>"));
    const plain = await watermarkBox(await render("Estúdio"));
    expect(tagged.heightShare).toBeLessThan(plain.heightShare * 0.7);
    // a lone & read as markup would refuse the text; drawn as typed, it renders
    await expect(render("Beatriz & Lucas")).resolves.toBeInstanceOf(Buffer);
  });
});
