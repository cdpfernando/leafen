/**
 * The rule of the F4 spike (AC 3 and AC 5 of `.specs/features/f4-pre-triagem/plan.md`): the shares
 * of each engine and signal from the owner-confirmed labels and the engine answers, the threshold
 * of each, which engine passes, the default engine, and whether criteria 34 and 35 apply.
 */

export const LABELS = [
  "desfocada",
  "olhos fechados",
  "fundo desfocado de propósito",
  "boa",
] as const;
export type Label = (typeof LABELS)[number];

export type Signal = "blurry" | "eyesClosed";
export const SIGNALS: Signal[] = ["blurry", "eyesClosed"];
/** The label that makes a photo bad for a signal. */
export const BAD_LABEL: Record<Signal, Label> = {
  blurry: "desfocada",
  eyesClosed: "olhos fechados",
};

/** The bar of AC 5: at least 80% flagged, at most 1 in 4 flags false, p95 up to 5 s, up to R$ 0,017. */
export const RULE = {
  minRecall: 0.8,
  maxFalseShare: 0.25,
  maxP95Ms: 5000,
  maxCostBrl: 0.017,
  /** Criterion 34: the watermark takes more than this many points off a signal's recall. */
  watermarkPoints: 10,
} as const;

/** Rounds away float noise, so 0.9 - 0.8 reads 0.1 (10 points), not 0.09999. */
function round(value: number): number {
  return Math.round(value * 1e9) / 1e9;
}

export type Shares = {
  /** Bad photos flagged over bad photos. */
  recall: number;
  /** Flags on photos that are not bad over all flags; 0 with no flag. */
  falseShare: number;
};

/** One photo: its labels and, for a signal, the probability an engine gave it. */
export type Scored = { labels: Label[]; probability: number };

export function shares(
  photos: Scored[],
  signal: Signal,
  threshold: number,
): Shares {
  const bad = photos.filter((p) => p.labels.includes(BAD_LABEL[signal]));
  const flagged = photos.filter((p) => p.probability >= threshold);
  const hits = flagged.filter((p) => p.labels.includes(BAD_LABEL[signal]));
  return {
    recall: bad.length === 0 ? 0 : round(hits.length / bad.length),
    falseShare:
      flagged.length === 0
        ? 0
        : round((flagged.length - hits.length) / flagged.length),
  };
}

/**
 * The threshold of an engine for a signal: the highest probability it gave that still flags at
 * least 80% of the bad photos - the fewest flags at the recall the rule asks for.
 */
export function chooseThreshold(photos: Scored[], signal: Signal): number {
  const candidates = [...new Set(photos.map((p) => p.probability))].sort(
    (a, b) => b - a,
  );
  for (const threshold of candidates)
    if (shares(photos, signal, threshold).recall >= RULE.minRecall)
      return threshold;
  return 0;
}

/** p95 by nearest rank. */
export function p95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(0.95 * sorted.length) - 1];
}

export type SignalResult = Shares & { p95Ms: number; costBrl: number };

/** Whether one engine passes one signal (AC 5); never without the written guarantee (AC 4). */
export function passes(result: SignalResult, guarantee: boolean): boolean {
  return (
    guarantee &&
    result.recall >= RULE.minRecall &&
    result.falseShare <= RULE.maxFalseShare &&
    result.p95Ms <= RULE.maxP95Ms &&
    result.costBrl <= RULE.maxCostBrl
  );
}

export type EngineResult = {
  engine: string;
  costBrl: number;
  guarantee: boolean;
  signals: Record<Signal, SignalResult>;
};

/** The signals an engine passes. */
export function passedSignals(result: EngineResult): Signal[] {
  return SIGNALS.filter((s) => passes(result.signals[s], result.guarantee));
}

/**
 * The default engine: of those that pass at least one signal, the one that passes the most, and
 * among those the cheaper (AC 5: if both pass, the cheaper wins); undefined when none passes (AC 6).
 */
export function defaultEngine(results: EngineResult[]): string | undefined {
  const passing = results
    .map((r) => ({ r, n: passedSignals(r).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.r.costBrl - b.r.costBrl);
  return passing[0]?.r.engine;
}

/** Criterion 34: the watermark takes more than 10 points off the recall (11 applies, 10 does not). */
export function criterion34Applies(
  recallWithout: number,
  recallWith: number,
): boolean {
  return round((recallWithout - recallWith) * 100) > RULE.watermarkPoints;
}

/** Criterion 35: `sharp` passes `blurry` on its shares (it runs locally: no time nor cost bar). */
export function criterion35Applies(sharp: Shares): boolean {
  return (
    sharp.recall >= RULE.minRecall && sharp.falseShare <= RULE.maxFalseShare
  );
}
