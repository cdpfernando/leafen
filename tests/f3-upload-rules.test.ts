import { describe, expect, it } from "vitest";
import {
  checkInBrowser,
  compareFileNames,
  type DroppedEntry,
  deleteJobWarning,
  filesOfEntries,
  formatJobDate,
  isSystemFile,
  packageLine,
  photoCount,
  SNIFF_BYTES,
  sentCount,
} from "../lib/upload-rules.ts";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// "ftypheic" after the box size: a HEIC's first bytes
const HEIC = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70]);
const TEXT = new TextEncoder().encode("olá, mundo");

describe("arquivo no navegador", () => {
  it("tipo pelos primeiros bytes e tamanho de 1 a 52428800", () => {
    expect(SNIFF_BYTES).toBe(8);
    // the name plays no part: a JPEG named .png is a JPEG, a text named .jpg is refused
    expect(checkInBrowser(JPEG, 4_000_000)).toEqual({
      ok: true,
      contentType: "image/jpeg",
    });
    expect(checkInBrowser(PNG, 4_000_000)).toEqual({
      ok: true,
      contentType: "image/png",
    });
    expect(checkInBrowser(HEIC, 4_000_000)).toEqual({
      ok: false,
      reason: "type",
    });
    expect(checkInBrowser(TEXT, 10)).toEqual({ ok: false, reason: "type" });
    expect(checkInBrowser(new Uint8Array([0xff, 0xd8]), 2)).toEqual({
      ok: false,
      reason: "type",
    });
    expect(checkInBrowser(JPEG, 52_428_800)).toEqual({
      ok: true,
      contentType: "image/jpeg",
    });
    expect(checkInBrowser(JPEG, 52_428_801)).toEqual({
      ok: false,
      reason: "size",
    });
    expect(checkInBrowser(JPEG, 1).ok).toBe(true);

    for (const name of [
      ".DS_Store",
      "._IMG_0001.JPG",
      "Thumbs.db",
      "desktop.ini",
      "DESKTOP.INI",
    ])
      expect(isSystemFile(name), name).toBe(true);
    for (const name of ["IMG_0001.JPG", "foto.thumbs.db.jpg"])
      expect(isSystemFile(name), name).toBe(false);
  });

  it("pasta solta é lida com as subpastas", async () => {
    const file = (name: string): DroppedEntry => ({
      isFile: true,
      isDirectory: false,
      file: (done) => done(new File([new Uint8Array([1])], name)),
    });
    const folder = (pages: DroppedEntry[][]): DroppedEntry => ({
      isFile: false,
      isDirectory: true,
      createReader: () => {
        const left = [...pages, []];
        return { readEntries: (done) => done(left.shift() ?? []) };
      },
    });
    const dropped = [
      file("solta.jpg"),
      folder([
        [file("a.jpg"), file("b.jpg")],
        [folder([[file("sub/c.jpg")]]), file("d.jpg")],
      ]),
    ];
    const files = await filesOfEntries(dropped);
    expect(files.map((f) => f.name)).toEqual([
      "solta.jpg",
      "a.jpg",
      "b.jpg",
      "sub/c.jpg",
      "d.jpg",
    ]);
  });
});

describe("ordem natural", () => {
  it("IMG_2 antes de IMG_10 e img_3 entre eles sem diferenciar caixa", () => {
    const names = [
      "IMG_10.JPG",
      "img_3.jpg",
      "IMG_0409.JPG",
      "IMG_2.JPG",
      "IMG_0408.JPG",
    ];
    expect([...names].sort(compareFileNames)).toEqual([
      "IMG_2.JPG",
      "img_3.jpg",
      "IMG_10.JPG",
      "IMG_0408.JPG",
      "IMG_0409.JPG",
    ]);
    expect(compareFileNames("IMG_2.JPG", "IMG_10.JPG")).toBeLessThan(0);
    expect(compareFileNames("IMG_0408.JPG", "IMG_0409.JPG")).toBeLessThan(0);
    expect(compareFileNames("IMG_2.JPG", "img_3.jpg")).toBeLessThan(0);
    expect(compareFileNames("img_3.jpg", "IMG_10.JPG")).toBeLessThan(0);
    // names equal but for case still have one order
    expect(compareFileNames("IMG_1.JPG", "img_1.jpg")).not.toBe(0);
    expect(Math.sign(compareFileNames("IMG_1.JPG", "img_1.jpg"))).toBe(
      -Math.sign(compareFileNames("img_1.jpg", "IMG_1.JPG")),
    );
  });
});

describe("textos", () => {
  it("data em DD mmm AAAA no fuso de São Paulo", () => {
    expect(formatJobDate(new Date("2026-12-07T02:30:00Z"))).toBe("06 dez 2026");
    expect(formatJobDate(new Date("2026-12-07T03:00:00Z"))).toBe("07 dez 2026");
    expect(formatJobDate(new Date("2026-01-05T12:00:00Z"))).toBe("05 jan 2026");
    expect(
      [3, 6, 9].map((m) => formatJobDate(new Date(Date.UTC(2026, m, 15, 12)))),
    ).toEqual(["15 abr 2026", "15 jul 2026", "15 out 2026"]);
  });

  it("singular de foto e de pacote", () => {
    expect(photoCount(1)).toBe("1 foto");
    expect(photoCount(0)).toBe("0 fotos");
    expect(photoCount(48)).toBe("48 fotos");
    expect(packageLine(1)).toBe("Pacote: 1 foto");
    expect(packageLine(30)).toBe("Pacote: 30 fotos");
    expect(sentCount(1)).toBe("1 enviada");
    expect(sentCount(48)).toBe("48 enviadas");
  });

  it("caixa de apagar o trabalho com 0, 1 e 48 fotos", () => {
    expect(deleteJobWarning(0)).toBe("Isso não pode ser desfeito.");
    expect(deleteJobWarning(1)).toBe(
      "A foto será apagada. Isso não pode ser desfeito.",
    );
    expect(deleteJobWarning(48)).toBe(
      "As 48 fotos serão apagadas. Isso não pode ser desfeito.",
    );
  });
});
