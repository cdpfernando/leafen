import { describe, expect, it } from "vitest";
import {
  blockReason,
  cleanCommitMessage,
  isProtected,
  newlyApproved,
  planBranch,
  protectedReason,
} from "../scripts/hooks-lib.ts";

const PHOTO_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "webp",
  "heic",
  "heif",
  "tif",
  "tiff",
  "raw",
  "dng",
  "cr2",
  "cr3",
  "nef",
  "arw",
];

describe("isProtected", () => {
  it("protects every path the plan denies", () => {
    for (const path of [
      ".env",
      ".env.local",
      "app/.env.production",
      "marca/logo.svg",
      "public/marca/cores.json",
      "e2e/fixtures/foto.JPG",
      "x.Cr3",
      "app\\.env.local",
      "public\\marca\\cores.json",
    ]) {
      expect(isProtected(path), path).toBe(true);
    }
    expect(PHOTO_EXTENSIONS).toHaveLength(14);
    for (const ext of PHOTO_EXTENSIONS) {
      expect(isProtected(`e2e/fixtures/a.${ext}`), ext).toBe(true);
      expect(isProtected(`a.${ext.toUpperCase()}`), ext).toBe(true);
    }
  });

  it("allows every path the plan allows", () => {
    for (const path of [
      ".env.example",
      "env.ts",
      "docs/env.md",
      "app/marca.ts",
      "marcador/a.ts",
      "public/icon.svg",
      "public/favicon.ico",
      "e2e/fixtures/a.avif",
      "foto.jpg.md",
      "e2e/fixtures/a.gif",
    ]) {
      expect(isProtected(path), path).toBe(false);
    }
  });

  it("protects .env and marca in any case", () => {
    for (const path of [
      ".ENV",
      ".Env.local",
      "app/.ENV.production",
      "MARCA/logo.svg",
      "public/Marca/cores.json",
    ]) {
      expect(isProtected(path), path).toBe(true);
    }
    expect(isProtected(".ENV.EXAMPLE")).toBe(false);
    expect(isProtected("app/Marca.ts")).toBe(false);
  });

  it("writes the reason with the path", () => {
    expect(protectedReason(".env")).toBe(
      "bloqueado: .env é protegido - .env*, marca/ e fotos ficam fora do Claude (PRD §8)",
    );
  });
});

describe("planBranch", () => {
  it("names the plan branch with and without an fN prefix", () => {
    expect(planBranch("f0-hooks")).toBe("feature/f0-plano-hooks");
    expect(planBranch("f2-conta")).toBe("feature/f2-plano-conta");
    expect(planBranch("f12-entrega-final")).toBe(
      "feature/f12-plano-entrega-final",
    );
    expect(planBranch("retencao")).toBe("feature/plano-retencao");
  });
});

describe("newlyApproved", () => {
  const approved = '# P\n\n**Approved**: 2026-12-07 - user: "ok"\n\n## X\n';

  it("finds an Approved line missing at HEAD or a plan not at HEAD", () => {
    expect(newlyApproved(approved, "# P\n\n## X\n")).toBe(
      '**Approved**: 2026-12-07 - user: "ok"',
    );
    expect(newlyApproved(approved, null)).toBe(
      '**Approved**: 2026-12-07 - user: "ok"',
    );
    expect(newlyApproved(approved.replaceAll("\n", "\r\n"), null)).toBe(
      '**Approved**: 2026-12-07 - user: "ok"',
    );
  });

  it("finds nothing for a template or pending Approved line", () => {
    for (const line of [
      '**Approved**: <written when the user approves - YYYY-MM-DD - user: "their words">',
      "**Approved**: pending",
      '**Approved**: 2026-12-07 - user: ""',
      "**Approved**: 2026-12-07",
    ]) {
      expect(newlyApproved(`# P\n\n${line}\n`, "# P\n"), line).toBeNull();
    }
  });

  it("finds nothing when the line is already at HEAD or absent", () => {
    expect(newlyApproved(`${approved}mais\n`, approved)).toBeNull();
    expect(newlyApproved("# P\n\n## X\n", null)).toBeNull();
    expect(newlyApproved("# P\n\n**Approved**:\n", null)).toBeNull();
    expect(newlyApproved("x **Approved**: hoje\n", null)).toBeNull();
  });
});

describe("blockReason", () => {
  it("keeps gate lines that fall before the last 80 lines", () => {
    const output = [
      "biome: falhou",
      "tsc: ok",
      ...Array.from({ length: 90 }, (_, i) => `depois ${i + 1}`),
      "vitest: ok",
      "playwright: falhou",
    ].join("\n");
    const lines = blockReason(output).split("\n");
    for (const gate of [
      "biome: falhou",
      "tsc: ok",
      "vitest: ok",
      "playwright: falhou",
    ]) {
      expect(lines, gate).toContain(gate);
    }
    expect(lines).not.toContain("depois 12");
    expect(lines).toContain("depois 13");
  });

  it("holds every gate line and the last 80 lines", () => {
    const body = Array.from({ length: 96 }, (_, i) => `linha ${i + 1}`);
    const output = [
      ...body,
      "biome: ok",
      "tsc: ok",
      "vitest: falhou",
      "playwright: ok",
    ].join("\n");
    const reason = blockReason(`${output}\n`);
    for (const line of [
      "biome: ok",
      "tsc: ok",
      "vitest: falhou",
      "playwright: ok",
    ]) {
      expect(reason).toContain(line);
    }
    const lines = reason.split("\n");
    for (let i = 21; i <= 96; i++) {
      expect(lines, `linha ${i}`).toContain(`linha ${i}`);
    }
    expect(lines).not.toContain("linha 20");
    expect(lines).not.toContain("linha 17");
  });
});

describe("cleanCommitMessage", () => {
  it("keeps # lines of a message given with -m", () => {
    expect(cleanCommitMessage("feat: x\n\n# nota\n")).toBe(
      "feat: x\n\n# nota\n",
    );
    expect(cleanCommitMessage("#wip\n\nfeat: x\n")).toBe("#wip\n\nfeat: x\n");
  });

  it("drops git's comment block from the editor", () => {
    expect(
      cleanCommitMessage(
        "feat: x\n\n# Please enter the commit message for your changes. Lines starting\n# with '#' will be ignored, and an empty message aborts the commit.\n#\n# On branch master\n",
      ),
    ).toBe("feat: x\n\n");
  });

  it("drops comment lines and everything below the scissors", () => {
    expect(
      cleanCommitMessage(
        "feat: x\n\ncorpo\n# Please enter the commit message\n# ------------------------ >8 ------------------------\ndiff --git a b\n",
      ),
    ).toBe("feat: x\n\ncorpo\n");
  });
});
