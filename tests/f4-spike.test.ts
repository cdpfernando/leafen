import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { makePreview, makeUnmarkedPreview } from "../lib/preview.ts";
import { triageEngineConfig } from "../lib/triage-engine.ts";
import { runSpike } from "../scripts/triage-spike.ts";
import {
  criterion34Applies,
  criterion35Applies,
  defaultEngine,
  type EngineResult,
  passes,
  type SignalResult,
} from "../scripts/triage-spike-lib.ts";
import {
  startTriageSubstitute,
  type TriageSubstitute,
} from "../scripts/triage-substitute-lib.ts";

const passing: SignalResult = {
  recall: 0.8,
  falseShare: 0.25,
  p95Ms: 5000,
  costBrl: 0.017,
};

describe("regra", () => {
  it("um motor passa um sinal com 80% de acerto, 1 em 4 falsos, p95 de 5 s e R$ 0,017", () => {
    expect(passes(passing, true)).toBe(true);
    expect(passes({ ...passing, recall: 0.799 }, true)).toBe(false);
    expect(passes({ ...passing, falseShare: 0.251 }, true)).toBe(false);
    expect(passes({ ...passing, p95Ms: 5001 }, true)).toBe(false);
    expect(passes({ ...passing, costBrl: 0.0171 }, true)).toBe(false);
  });

  it("o mais barato que passa é o padrão e só com a garantia", () => {
    const engine = (
      name: string,
      costBrl: number,
      guarantee: boolean,
      recall = 0.9,
    ): EngineResult => ({
      engine: name,
      costBrl,
      guarantee,
      signals: {
        blurry: { ...passing, recall, costBrl },
        eyesClosed: { ...passing, recall, costBrl },
      },
    });
    expect(
      defaultEngine([
        engine("jev", 0.01, true),
        engine("vision_llm", 0.005, true),
      ]),
    ).toBe("vision_llm");
    expect(
      defaultEngine([
        engine("jev", 0.01, true),
        engine("vision_llm", 0.005, false),
      ]),
    ).toBe("jev");
    expect(
      defaultEngine([
        engine("jev", 0.01, false),
        engine("vision_llm", 0.005, false),
      ]),
    ).toBeUndefined();
    expect(
      defaultEngine([
        engine("jev", 0.01, true, 0.5),
        engine("vision_llm", 0.005, true, 0.5),
      ]),
    ).toBeUndefined();
  });

  it("critério 34 com 11 pontos e não com 10, critério 35 quando o sharp passa", () => {
    expect(criterion34Applies(0.9, 0.79)).toBe(true);
    expect(criterion34Applies(0.9, 0.8)).toBe(false);
    expect(criterion35Applies({ recall: 0.8, falseShare: 0.25 })).toBe(true);
    expect(criterion35Applies({ recall: 0.75, falseShare: 0.25 })).toBe(false);
    expect(criterion35Applies({ recall: 0.8, falseShare: 0.3 })).toBe(false);
  });
});

let substitute: TriageSubstitute | undefined;
let dir: string | undefined;
afterEach(async () => {
  await substitute?.close();
  if (dir) await rm(dir, { recursive: true, force: true });
  substitute = undefined;
  dir = undefined;
});

describe("spike", () => {
  it("manda ao motor a prévia da F3 com e sem marca d'água pela fronteira", async () => {
    substitute = await startTriageSubstitute({
      decide: () => ({ kind: "answer", blurry: 0.3, eyesClosed: 0.6 }),
    });
    dir = await mkdtemp(join(tmpdir(), "f4-spike-"));
    const original = await sharp({
      create: {
        width: 2400,
        height: 1600,
        channels: 3,
        background: { r: 90, g: 120, b: 150 },
      },
    })
      .jpeg()
      .toBuffer();
    await writeFile(join(dir, "p01.jpg"), original);
    const brand = { businessName: "Estúdio Teste", logo: undefined };
    const engine = triageEngineConfig({
      TRIAGE_ENGINE: "jev",
      TYPESAFE_API_KEY: "t",
      TRIAGE_ENDPOINT: substitute.url,
    });
    if (!engine) throw new Error("sem motor");

    const results = await runSpike({
      photosDir: dir,
      ids: ["p01"],
      engines: [engine],
      brand,
    });

    const marked = await makePreview(original, brand);
    const unmarked = await makeUnmarkedPreview(original);
    expect(marked.equals(unmarked)).toBe(false);
    expect(substitute.received.map((r) => Buffer.from(r.image))).toEqual([
      marked,
      unmarked,
    ]);
    expect(results).toHaveLength(2);
    expect(results.map((r) => [r.id, r.engine, r.watermark])).toEqual([
      ["p01", "jev", true],
      ["p01", "jev", false],
    ]);
    for (const r of results) {
      expect(r.answer).toEqual({ blurry: 0.3, eyesClosed: 0.6 });
      expect(r.ms).toBeGreaterThanOrEqual(0);
    }
    expect(await readFile(join(dir, "p01.jpg"))).toEqual(original);
  });
});
