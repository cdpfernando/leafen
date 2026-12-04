import { describe, expect, it } from "vitest";
import { GATES, runGates, summarize } from "../scripts/gates-lib.ts";

const ok = (name: string) => ({ name, ok: true });
const failed = (name: string) => ({ name, ok: false });

describe("GATES", () => {
  it("lists biome tsc vitest playwright in order with their commands", () => {
    expect(GATES).toEqual([
      { name: "biome", command: "biome ci" },
      { name: "tsc", command: "tsc --noEmit" },
      { name: "vitest", command: "vitest run" },
      { name: "playwright", command: "playwright test" },
    ]);
  });
});

describe("runGates", () => {
  it("runs every gate in order even after a failure", () => {
    const ran: string[] = [];
    const exitCodes: Record<string, number> = {
      "biome ci": 1,
      "tsc --noEmit": 0,
      "vitest run": 2,
      "playwright test": 0,
    };
    const results = runGates(GATES, (command) => {
      ran.push(command);
      return exitCodes[command];
    });
    expect(ran).toEqual([
      "biome ci",
      "tsc --noEmit",
      "vitest run",
      "playwright test",
    ]);
    expect(results).toEqual([
      failed("biome"),
      ok("tsc"),
      failed("vitest"),
      ok("playwright"),
    ]);
  });
});

describe("summarize", () => {
  it("all four ok prints four ok lines and exits 0", () => {
    expect(
      summarize([ok("biome"), ok("tsc"), ok("vitest"), ok("playwright")]),
    ).toEqual({
      lines: ["biome: ok", "tsc: ok", "vitest: ok", "playwright: ok"],
      exitCode: 0,
    });
  });

  it("only biome fails exits 1", () => {
    expect(
      summarize([failed("biome"), ok("tsc"), ok("vitest"), ok("playwright")]),
    ).toEqual({
      lines: ["biome: falhou", "tsc: ok", "vitest: ok", "playwright: ok"],
      exitCode: 1,
    });
  });

  it("only playwright fails exits 1", () => {
    expect(
      summarize([ok("biome"), ok("tsc"), ok("vitest"), failed("playwright")]),
    ).toEqual({
      lines: ["biome: ok", "tsc: ok", "vitest: ok", "playwright: falhou"],
      exitCode: 1,
    });
  });

  it("tsc fails and the next three pass exits 1", () => {
    expect(
      summarize([ok("biome"), failed("tsc"), ok("vitest"), ok("playwright")]),
    ).toEqual({
      lines: ["biome: ok", "tsc: falhou", "vitest: ok", "playwright: ok"],
      exitCode: 1,
    });
  });

  it("every gate failing exits 1", () => {
    expect(
      summarize([
        failed("biome"),
        failed("tsc"),
        failed("vitest"),
        failed("playwright"),
      ]),
    ).toEqual({
      lines: [
        "biome: falhou",
        "tsc: falhou",
        "vitest: falhou",
        "playwright: falhou",
      ],
      exitCode: 1,
    });
  });

  it("no result exits 1", () => {
    expect(summarize([])).toEqual({ lines: [], exitCode: 1 });
  });
});
