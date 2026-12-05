import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  commitsToLint,
  lintMessage,
  lintRange,
  report,
} from "../scripts/commits-lib.ts";

let repo: string;

function git(...args: string[]): string {
  return execFileSync(
    "git",
    [
      "-c",
      "user.name=prova",
      "-c",
      "user.email=prova@example.invalid",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd: repo, encoding: "utf8" },
  ).trim();
}

function commit(message: string): string {
  git("commit", "--allow-empty", "-q", "-m", message);
  return git("rev-parse", "HEAD");
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "leafen-commits-"));
  git("init", "-q", "-b", "main");
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe("config-conventional", () => {
  it("passes and fails the plan's messages with their rules", async () => {
    const header101 = `feat: ${"a".repeat(95)}`;
    expect(header101).toHaveLength(101);
    const cases: [string, boolean, string | null][] = [
      ["feat: adiciona galeria", true, null],
      ["fix(ci)!: troca o runner", true, null],
      ["adiciona galeria", false, "type-empty"],
      ["feature: adiciona galeria", false, "type-enum"],
      ["feat: Adiciona galeria", false, "subject-case"],
      [header101, false, "header-max-length"],
      ["Update file", false, "type-empty"],
    ];
    for (const [message, valid, rule] of cases) {
      const result = await lintMessage(message);
      expect({ message, ok: result.ok }).toEqual({ message, ok: valid });
      if (rule) {
        expect(result.problems.map((p) => p.rule)).toContain(rule);
      } else {
        expect(result.problems).toEqual([]);
      }
    }
  });
});

describe("commitsToLint", () => {
  it("lists the single-parent commits of base..head oldest first", () => {
    const base = commit("chore: base");
    const first = commit("feat: um");
    const second = commit("feat: dois");
    expect(commitsToLint(base, second, repo)).toEqual([first, second]);
  });
});

describe("lintRange", () => {
  it("names only the invalid middle commit of three", async () => {
    const base = commit("chore: base");
    const first = commit("feat: adiciona galeria");
    const middle = commit("feat: Adiciona galeria");
    const last = commit("fix(ci)!: troca o runner");
    const results = await lintRange(base, last, repo);
    expect(results.map((r) => [r.sha, r.ok])).toEqual([
      [first, true],
      [middle, false],
      [last, true],
    ]);
    expect(results[1].problems.map((p) => p.rule)).toEqual(["subject-case"]);
  });

  it("skips commits with two parents whatever their message", async () => {
    const base = commit("chore: base");
    git("checkout", "-q", "-b", "lado");
    const side = commit("feat: lado");
    git("checkout", "-q", "main");
    const main = commit("feat: principal");
    git("merge", "-q", "--no-ff", "lado", "-m", "Update file");
    const merge = git("rev-parse", "HEAD");
    const results = await lintRange(base, merge, repo);
    expect(results.map((r) => r.sha).sort()).toEqual([side, main].sort());
    expect(results.every((r) => r.ok)).toBe(true);
  });
});

describe("lintRange without commitlint's default ignores", () => {
  it("fails one-parent commits whose header commitlint would ignore", async () => {
    const base = commit("chore: base");
    const headers = [
      "Merge branch 'develop' into feature/x",
      "Merge pull request #12 from cdpfernando/develop",
      'Revert "feat: adiciona galeria"',
      "fixup! feat: adiciona galeria",
      "Automatic merge of develop",
    ];
    const shas = headers.map((h) => commit(h));
    const results = await lintRange(base, shas[shas.length - 1], repo);
    expect(results.map((r) => [r.sha, r.ok])).toEqual(
      shas.map((sha) => [sha, false]),
    );
  });
});

describe("report", () => {
  it("names each failing sha and rule and exits 1", () => {
    const good = "a".repeat(40);
    const bad = "b".repeat(40);
    const { lines, exitCode } = report([
      { sha: good, ok: true, problems: [] },
      {
        sha: bad,
        ok: false,
        problems: [
          { rule: "type-empty", message: "type may not be empty" },
          { rule: "subject-empty", message: "subject may not be empty" },
        ],
      },
    ]);
    expect(lines).toEqual([
      `${good}: ok`,
      `${bad}: falhou [type-empty] type may not be empty`,
      `${bad}: falhou [subject-empty] subject may not be empty`,
      "commits: falhou",
    ]);
    expect(exitCode).toBe(1);
    expect(report([{ sha: good, ok: true, problems: [] }])).toEqual({
      lines: [`${good}: ok`, "commits: ok"],
      exitCode: 0,
    });
  });
});
