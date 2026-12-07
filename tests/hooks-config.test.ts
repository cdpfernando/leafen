import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

type Hook = { type: string; command: string; timeout?: number };
type Matcher = { matcher?: string; hooks: Hook[] };
const settings: { hooks: Record<string, Matcher[]> } = JSON.parse(
  read(".claude/settings.json"),
);
const command = (event: string) =>
  `node "$CLAUDE_PROJECT_DIR/scripts/hooks.ts" ${event}`;

describe(".claude/settings.json", () => {
  it("wires the four events to scripts/hooks.ts", () => {
    expect(Object.keys(settings.hooks).sort()).toEqual([
      "PostToolUse",
      "PreToolUse",
      "SessionStart",
      "Stop",
    ]);
    const only = (event: string) => {
      expect(settings.hooks[event], event).toHaveLength(1);
      expect(settings.hooks[event][0].hooks, event).toHaveLength(1);
      return settings.hooks[event][0];
    };
    expect(only("PreToolUse").matcher).toBe(
      "Write|Edit|MultiEdit|NotebookEdit",
    );
    expect(only("PreToolUse").hooks[0]).toMatchObject({
      type: "command",
      command: command("escrita"),
    });
    expect(only("PostToolUse").matcher).toBe("Write|Edit|MultiEdit");
    expect(only("PostToolUse").hooks[0]).toMatchObject({
      type: "command",
      command: command("formato"),
    });
    expect(only("SessionStart").hooks[0]).toMatchObject({
      type: "command",
      command: command("sessao"),
    });
    expect(only("Stop").matcher).toBeUndefined();
    expect(only("Stop").hooks[0]).toMatchObject({
      type: "command",
      command: command("fim"),
    });
  });

  it("gives the Stop hook a 900 second timeout", () => {
    expect(settings.hooks.Stop[0].hooks[0].timeout).toBe(900);
  });

  it("loads the session hook on startup resume clear and compact", () => {
    expect(settings.hooks.SessionStart[0].matcher).toBe(
      "startup|resume|clear|compact",
    );
  });
});

describe(".githooks", () => {
  it("runs commit-msg through scripts/hooks.ts as an executable", () => {
    const hook = read(".githooks/commit-msg");
    expect(hook.startsWith("#!/bin/sh\n")).toBe(true);
    expect(hook).toContain(
      'exec node "$(dirname "$0")/../scripts/hooks.ts" commit-msg "$1"',
    );
    expect(hook).not.toContain("\r");
    const mode = execFileSync(
      "git",
      ["ls-files", "--stage", ".githooks/commit-msg"],
      { cwd: root, encoding: "utf8" },
    );
    expect(mode.startsWith("100755 ")).toBe(true);
  });
});

describe("package.json", () => {
  it("runs the hooks prepare on install even when node_modules is up to date", () => {
    const pkg = JSON.parse(read("package.json"));
    expect(pkg.scripts.prepare).toBe("node scripts/hooks.ts prepare");
    const workspace = parse(read("pnpm-workspace.yaml"));
    expect(workspace.optimisticRepeatInstall).toBe(false);
  });
});

type Step = { uses?: string; run?: string; with?: Record<string, string> };
type Job = { steps: Step[] };
const jobsOf = (file: string): Record<string, Job> =>
  parse(read(`.github/workflows/${file}`)).jobs;

describe("workflows", () => {
  it("passes disableAllHooks to every claude-code-action step", () => {
    const agents: string[] = [];
    for (const file of ["implementador.yml", "revisor.yml"]) {
      for (const [name, job] of Object.entries(jobsOf(file))) {
        for (const step of job.steps) {
          if (!step.uses?.startsWith("anthropics/claude-code-action")) continue;
          agents.push(`${file}#${name}`);
          expect(step.with?.claude_args, `${file}#${name}`).toContain(
            `--settings '{"disableAllHooks":true}'`,
          );
        }
      }
    }
    expect(agents.sort()).toEqual([
      "implementador.yml#issue",
      "implementador.yml#rodada",
      "revisor.yml#revisao",
    ]);
  });

  it("installs before the agent so commit-msg is on in the agent's checkout", () => {
    const jobs = jobsOf("implementador.yml");
    const at = (job: Job, test: (s: Step) => boolean) => {
      const i = job.steps.findIndex(test);
      expect(i).toBeGreaterThanOrEqual(0);
      return i;
    };
    const install = (s: Step) =>
      /(^|\n)pnpm install --frozen-lockfile(\n|$)/.test(s.run ?? "");
    const agent = (s: Step) =>
      s.uses?.startsWith("anthropics/claude-code-action") ?? false;

    const issue = jobs.issue;
    expect(at(issue, install)).toBeLessThan(at(issue, agent));
    expect(
      issue.steps.filter((s) => s.uses?.startsWith("actions/checkout")),
    ).toHaveLength(1);

    const rodada = jobs.rodada;
    const checkouts = rodada.steps
      .map((s, i) => (s.uses?.startsWith("actions/checkout") ? i : -1))
      .filter((i) => i >= 0);
    expect(checkouts).toHaveLength(2);
    expect(rodada.steps[checkouts[1]].with?.ref).toBe(
      `$${"{{"} steps.rodada.outputs.branch }}`,
    );
    expect(at(rodada, install)).toBeGreaterThan(checkouts[1]);
    expect(at(rodada, install)).toBeLessThan(at(rodada, agent));
  });
});
