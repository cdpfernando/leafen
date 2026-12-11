import { describe, expect, it } from "vitest";
import {
  blockReason,
  cleanCommitMessage,
  isProtected,
  newlyApproved,
  planBranch,
  protectedReason,
  sessionContext,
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

/** A `|` escaped inside a markdown table cell. */
const ESCAPED_PIPE = String.fromCharCode(92, 124);
const decisionRow = (
  n: number,
  status: string,
  decision: string,
  scope = "sessão",
) =>
  `| AD-${String(n).padStart(3, "0")} | ${decision} | razão ${n} ${"r".repeat(200)} | ${status} | 2026-12-07 | ${scope} |`;
const stateOf = (rows: string[]) =>
  `# Project state\n\n## Decisions\n\n| ID | Decision | Rationale | Status | Date |\n| --- | --- | --- | --- | --- |\n${rows.join("\n")}\n`;

describe("sessionContext", () => {
  it("prints the whole file under 10000 characters", () => {
    const base = stateOf([decisionRow(1, "active", "uma")]);
    const state = base + "x".repeat(9_999 - base.length);
    expect(state).toHaveLength(9_999);
    expect(sessionContext(state)).toBe(state);
  });

  it("keeps only active decisions with ID and Decision when the file is large", () => {
    const rows = Array.from({ length: 40 }, (_, i) =>
      decisionRow(
        i + 1,
        i === 3 || i === 7 ? `superseded by AD-0${i + 20}` : "active",
        `decisão ${i + 1} com a ${ESCAPED_PIPE} barra`,
      ),
    );
    const state = stateOf(rows);
    expect(state.length).toBeGreaterThanOrEqual(10_000);
    const out = sessionContext(state);
    expect(out.length).toBeLessThan(10_000);
    for (let n = 1; n <= 40; n++) {
      const id = `AD-${String(n).padStart(3, "0")}`;
      if (n === 4 || n === 8) {
        expect(out, id).not.toContain(`| ${id} |`);
      } else {
        expect(out, id).toContain(
          `| ${id} | decisão ${n} com a ${ESCAPED_PIPE} barra |`,
        );
      }
    }
    expect(out).not.toContain("razão");
    expect(out).toContain(".specs/STATE.md");
    expect(out).not.toContain("omitidas");
    expect(out).not.toContain("escopo `plano`");
  });

  it("leaves the active plano decisions in the file and counts them", () => {
    const rows = Array.from({ length: 40 }, (_, i) =>
      decisionRow(
        i + 1,
        i === 5 ? "superseded by AD-041" : "active",
        `decisão ${i + 1}`,
        i % 3 === 0 ? "plano" : "sessão",
      ),
    );
    const state = stateOf(rows);
    expect(state.length).toBeGreaterThanOrEqual(10_000);
    const out = sessionContext(state);
    for (let n = 1; n <= 40; n++) {
      const id = `AD-${String(n).padStart(3, "0")}`;
      if ((n - 1) % 3 === 0 || n === 6) {
        expect(out, id).not.toContain(`| ${id} |`);
      } else {
        expect(out, id).toContain(`| ${id} | decisão ${n} |`);
      }
    }
    expect(out).toContain(
      "14 decisões ativas de escopo `plano` ficaram em .specs/STATE.md",
    );
  });

  it("keeps an active decision without a Scope cell", () => {
    const rows = Array.from({ length: 40 }, (_, i) =>
      decisionRow(i + 1, "active", `decisão ${i + 1}`, "plano"),
    );
    rows.push(
      `| AD-041 | sem escopo | razão ${"r".repeat(200)} | active | 2026-12-07 |`,
    );
    const out = sessionContext(stateOf(rows));
    expect(out).toContain("| AD-041 | sem escopo |");
    expect(out).not.toContain("| AD-001 |");
    expect(out).toContain("40 decisões ativas de escopo `plano`");
  });

  it("compacts a file of exactly 10000 characters", () => {
    const base = stateOf([decisionRow(1, "active", "uma")]);
    const state = base + "x".repeat(10_000 - base.length);
    expect(state).toHaveLength(10_000);
    expect(sessionContext(state)).not.toBe(state);
    expect(sessionContext(state)).toContain("| AD-001 | uma |");
  });

  it("keeps the newest active decisions that fit and counts the omitted", () => {
    const rows = Array.from({ length: 80 }, (_, i) =>
      decisionRow(i + 1, "active", `decisão ${i + 1} ${"d".repeat(300)}`),
    );
    const out = sessionContext(stateOf(rows));
    expect(out.length).toBeLessThan(10_000);
    const omitted = Number(
      /(\d+) decisões ativas mais antigas omitidas/.exec(out)?.[1],
    );
    expect(omitted).toBeGreaterThan(0);
    const kept = out.split("\n").filter((l) => l.startsWith("| AD-"));
    expect(kept).toHaveLength(80 - omitted);
    expect(kept[0]).toContain(`| AD-${String(omitted + 1).padStart(3, "0")} |`);
    expect(kept.at(-1)).toContain("| AD-080 |");
    const oneMore = `| AD-${String(omitted).padStart(3, "0")} | decisão ${omitted} ${"d".repeat(300)} |`;
    expect(out.length + oneMore.length + 1).toBeGreaterThanOrEqual(10_000);
  });
});
