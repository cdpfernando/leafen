export type Gate = { name: string; command: string };
export type GateResult = { name: string; ok: boolean };

export const GATES: readonly Gate[] = [
  { name: "biome", command: "biome ci" },
  { name: "tsc", command: "tsc --noEmit" },
  { name: "vitest", command: "vitest run" },
  { name: "playwright", command: "playwright test" },
];

/** Runs every gate in order, whatever the previous one returned. */
export function runGates(
  gates: readonly Gate[],
  exec: (command: string) => number,
): GateResult[] {
  return gates.map((gate) => ({
    name: gate.name,
    ok: exec(gate.command) === 0,
  }));
}

/** One line per gate, and 0 only when there were results and every one passed. */
export function summarize(results: readonly GateResult[]): {
  lines: string[];
  exitCode: 0 | 1;
} {
  const lines = results.map((r) => `${r.name}: ${r.ok ? "ok" : "falhou"}`);
  const passed = results.length > 0 && results.every((r) => r.ok);
  return { lines, exitCode: passed ? 0 : 1 };
}
