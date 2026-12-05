import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import lint from "@commitlint/lint";
import load from "@commitlint/load";

export type Problem = { rule: string; message: string };
export type CommitResult = { sha: string; ok: boolean; problems: Problem[] };

const configRoot = fileURLToPath(new URL("..", import.meta.url));

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

/** The commits `base..head` adds that have one parent, oldest first. */
export function commitsToLint(
  base: string,
  head: string,
  cwd: string,
): string[] {
  return git(cwd, "rev-list", "--no-merges", "--reverse", `${base}..${head}`)
    .split("\n")
    .filter(Boolean);
}

/** Lints one message with the repository's commitlint config. */
export async function lintMessage(
  message: string,
): Promise<{ ok: boolean; problems: Problem[] }> {
  const config = await load({}, { cwd: configRoot });
  const result = await lint(message, config.rules, {
    parserOpts: config.parserPreset?.parserOpts as never,
    plugins: config.plugins,
    ignores: config.ignores,
    defaultIgnores: config.defaultIgnores,
  });
  return {
    ok: result.valid,
    problems: result.errors.map((e) => ({ rule: e.name, message: e.message })),
  };
}

export async function lintRange(
  base: string,
  head: string,
  cwd: string,
): Promise<CommitResult[]> {
  const results: CommitResult[] = [];
  for (const sha of commitsToLint(base, head, cwd)) {
    const message = git(cwd, "log", "-1", "--format=%B", sha);
    results.push({ sha, ...(await lintMessage(message)) });
  }
  return results;
}

/** One line per commit and per broken rule, then the verdict; exit 1 if any commit failed. */
export function report(results: readonly CommitResult[]): {
  lines: string[];
  exitCode: 0 | 1;
} {
  const lines = results.flatMap((r) =>
    r.ok
      ? [`${r.sha}: ok`]
      : r.problems.map((p) => `${r.sha}: falhou [${p.rule}] ${p.message}`),
  );
  const failed = results.some((r) => !r.ok);
  lines.push(`commits: ${failed ? "falhou" : "ok"}`);
  return { lines, exitCode: failed ? 1 : 0 };
}
