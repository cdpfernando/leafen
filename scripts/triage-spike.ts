import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import {
  makePreview,
  makeUnmarkedPreview,
  type WatermarkBrand,
} from "../lib/preview.ts";
import {
  ANTHROPIC_BASE_URL,
  askEngine,
  type EngineConfig,
  type TriageProbabilities,
  triageEngineConfig,
} from "../lib/triage-engine.ts";

/**
 * The runner of the F4 spike (AC 3): each photo's F3 preview, with the watermark and without it,
 * through the app's engine boundary (door 2), one call each, timed. The photos are in `photosDir`
 * as `<id>.jpg` and never versioned; the answers go to `spike/results.json`.
 *
 *   TRIAGE_ENGINE=jev TYPESAFE_API_KEY=... node scripts/triage-spike.ts jev
 *   TRIAGE_ENGINE=vision_llm ANTHROPIC_API_KEY=... node scripts/triage-spike.ts vision_llm
 *   node scripts/triage-spike.ts vision_llm    (no key: the `ant auth login` profile "default")
 *   node scripts/triage-spike.ts sharp
 */

export type SpikeAnswer = {
  id: string;
  engine: string;
  watermark: boolean;
  /** Undefined when the boundary returned no result (AC 9). */
  answer: TriageProbabilities | undefined;
  ms: number;
};

export async function runSpike(options: {
  photosDir: string;
  ids: string[];
  engines: EngineConfig[];
  brand: WatermarkBrand;
}): Promise<SpikeAnswer[]> {
  const answers: SpikeAnswer[] = [];
  for (const id of options.ids) {
    const original = new Uint8Array(
      await readFile(join(options.photosDir, `${id}.jpg`)),
    );
    const previews = [
      { watermark: true, bytes: await makePreview(original, options.brand) },
      { watermark: false, bytes: await makeUnmarkedPreview(original) },
    ];
    for (const engine of options.engines)
      for (const { watermark, bytes } of previews) {
        const started = performance.now();
        const answer = await askEngine(engine, new Uint8Array(bytes));
        answers.push({
          id,
          engine: engine.engine,
          watermark,
          answer,
          ms: Math.round(performance.now() - started),
        });
      }
  }
  return answers;
}

/** The local baseline of AC 3: `sharp` `stats().sharpness` of the preview without watermark. */
export async function sharpness(original: Uint8Array): Promise<number> {
  const stats = await sharp(await makeUnmarkedPreview(original)).stats();
  return stats.sharpness;
}

const SPIKE_DIR = join(
  import.meta.dirname,
  "..",
  ".specs",
  "features",
  "f4-pre-triagem",
  "spike",
);
/** The brand of the spike's watermark: text only, as a photographer with no logo has. */
export const SPIKE_BRAND: WatermarkBrand = {
  businessName: "Estúdio Exemplo",
  logo: undefined,
};

type Results = {
  answers: SpikeAnswer[];
  sharpness: { id: string; sharpness: number }[];
};

async function main(which: string): Promise<void> {
  const labels = JSON.parse(
    await readFile(join(SPIKE_DIR, "labels.json"), "utf8"),
  ) as { photos: { id: string }[] };
  const ids = labels.photos.map((p) => p.id);
  const photosDir = join(SPIKE_DIR, "photos");
  const file = join(SPIKE_DIR, "results.json");
  let results: Results = { answers: [], sharpness: [] };
  try {
    results = JSON.parse(await readFile(file, "utf8"));
  } catch {}
  if (which === "sharp") {
    results.sharpness = [];
    for (const id of ids)
      results.sharpness.push({
        id,
        sharpness: await sharpness(
          new Uint8Array(await readFile(join(photosDir, `${id}.jpg`))),
        ),
      });
  } else {
    const engine =
      triageEngineConfig(process.env) ??
      (which === "vision_llm"
        ? {
            engine: "vision_llm" as const,
            apiKey: "",
            baseUrl: ANTHROPIC_BASE_URL,
            profile: process.env.ANTHROPIC_PROFILE || "default",
          }
        : undefined);
    if (!engine || engine.engine !== which)
      throw new Error(
        `TRIAGE_ENGINE=${which} e a chave do motor são necessários`,
      );
    const answers = await runSpike({
      photosDir,
      ids,
      engines: [engine],
      brand: SPIKE_BRAND,
    });
    results.answers = [
      ...results.answers.filter((a) => a.engine !== which),
      ...answers,
    ];
  }
  await writeFile(file, `${JSON.stringify(results, null, 2)}\n`);
  console.log(`spike ${which}: ${ids.length} fotos em ${file}`);
}

if (import.meta.main) await main(process.argv[2] ?? "");
