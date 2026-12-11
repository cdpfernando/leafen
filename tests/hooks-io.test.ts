import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { lintMessage } from "../scripts/commits-lib.ts";
import {
  type EndOfTurnDeps,
  endOfTurn,
  type GhResult,
} from "../scripts/hooks-lib.ts";

const root = join(import.meta.dirname, "..");
const cli = join(root, "scripts", "hooks.ts");
const SLOW = 120_000;

const temps: string[] = [];
const temp = (prefix: string, base = tmpdir()) => {
  const dir = mkdtempSync(join(base, prefix));
  temps.push(dir);
  return dir;
};
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

function hook(
  event: string,
  input: unknown,
  env: Record<string, string> = {},
  cwd = root,
) {
  const run = spawnSync(process.execPath, [cli, event], {
    cwd,
    input: JSON.stringify(input),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: root, ...env },
  });
  return { code: run.status, stdout: run.stdout, stderr: run.stderr };
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function tryGit(cwd: string, ...args: string[]) {
  const run = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: run.status, output: `${run.stdout}${run.stderr}` };
}

function write(dir: string, path: string, content: string) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), content);
}

const read = (dir: string, path: string) =>
  readFileSync(join(dir, path), "utf8");

function newRepo(prefix = "hooks-repo-"): string {
  const dir = temp(prefix);
  git(dir, "init", "-q", "-b", "develop");
  git(dir, "config", "user.name", "Dona Teste");
  git(dir, "config", "user.email", "dona@example.com");
  git(dir, "config", "core.autocrlf", "false");
  return dir;
}

describe("formato", () => {
  const scratch = temp("hooks-teste-", root);
  const post = (file: string) =>
    hook("formato", {
      hook_event_name: "PostToolUse",
      tool_name: "Write",
      tool_input: { file_path: file },
    });

  it(
    "leaves a tsx with 4 spaces exactly as biome check --write does",
    () => {
      const original =
        "export default function Page() {\n    return <main>oi</main>;\n}\n";
      const edited = join(scratch, "page.tsx");
      const reference = join(scratch, "referencia.tsx");
      writeFileSync(edited, original);
      writeFileSync(reference, original);
      const run = post(edited);
      const biome = spawnSync(
        "pnpm",
        ["exec", "biome", "check", "--write", `"${reference}"`],
        { cwd: root, shell: true, encoding: "utf8" },
      );
      expect(biome.status).toBe(0);
      expect(run.code).toBe(0);
      const result = readFileSync(edited, "utf8");
      expect(result).toBe(readFileSync(reference, "utf8"));
      expect(result).not.toBe(original);
      expect(result).toContain("\n  return <main>oi</main>;\n");
    },
    SLOW,
  );

  it(
    "sorts the imports of a ts file",
    () => {
      const file = join(scratch, "imports.ts");
      writeFileSync(
        file,
        'import { join } from "node:path";\nimport { readFileSync } from "node:fs";\n\nexport const c = [join, readFileSync];\n',
      );
      expect(post(file).code).toBe(0);
      expect(readFileSync(file, "utf8")).toBe(
        'import { readFileSync } from "node:fs";\nimport { join } from "node:path";\n\nexport const c = [join, readFileSync];\n',
      );
    },
    SLOW,
  );

  it(
    "exits 2 naming noUnusedVariables and the file",
    () => {
      const file = join(scratch, "sobra.ts");
      writeFileSync(
        file,
        "export function f() {\n  const sobra = 1;\n  return 2;\n}\n",
      );
      const run = post(file);
      expect(run.code).toBe(2);
      expect(run.stderr).toContain("noUnusedVariables");
      expect(run.stderr).toContain("sobra.ts");
    },
    SLOW,
  );

  it(
    "exits 0 with empty stderr on a clean file",
    () => {
      const file = join(scratch, "limpo.ts");
      writeFileSync(file, "export const limpo = 1;\n");
      const run = post(file);
      expect(run.code).toBe(0);
      expect(run.stderr).toBe("");
      expect(readFileSync(file, "utf8")).toBe("export const limpo = 1;\n");
    },
    SLOW,
  );

  it(
    "leaves a file outside the project untouched",
    () => {
      const file = join(temp("hooks-fora-"), "fora.ts");
      const content = "export   const fora=1\n";
      writeFileSync(file, content);
      expect(post(file)).toEqual({ code: 0, stdout: "", stderr: "" });
      expect(readFileSync(file, "utf8")).toBe(content);
    },
    SLOW,
  );

  it(
    "leaves a markdown a .specs python and an unknown extension untouched",
    () => {
      const specs = temp("hooks-teste-", join(root, ".specs", "features"));
      const files = {
        [join(scratch, "nota.md")]: "#   Título\n*  item   \n\n\n\nfim",
        [join(specs, "verify.py")]: "def  f( ):\n        return   1\n",
        [join(scratch, "dados.xyzw")]: '{  "a":1   }\n',
      };
      for (const [file, content] of Object.entries(files)) {
        writeFileSync(file, content);
        const run = post(file);
        expect(run, file).toEqual({ code: 0, stdout: "", stderr: "" });
        expect(readFileSync(file, "utf8"), file).toBe(content);
      }
    },
    SLOW,
  );
});

describe("escrita", () => {
  const pre = (tool: string, input: Record<string, string>) =>
    hook("escrita", {
      hook_event_name: "PreToolUse",
      tool_name: tool,
      tool_input: input,
    });

  it("denies a protected path with the exact reason", () => {
    const run = pre("Write", { file_path: join(root, ".env"), content: "x" });
    expect(run.code).toBe(0);
    expect(JSON.parse(run.stdout)).toEqual({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          "bloqueado: .env é protegido - .env*, marca/ e fotos ficam fora do Claude (PRD §8)",
      },
    });
  });

  it("reads notebook_path for NotebookEdit", () => {
    const run = pre("NotebookEdit", {
      notebook_path: join(root, "marca", "a.ipynb"),
      new_source: "x",
    });
    expect(JSON.parse(run.stdout).hookSpecificOutput).toMatchObject({
      permissionDecision: "deny",
      permissionDecisionReason:
        "bloqueado: marca/a.ipynb é protegido - .env*, marca/ e fotos ficam fora do Claude (PRD §8)",
    });
  });

  it("denies .ENV in upper case", () => {
    const run = pre("Write", { file_path: join(root, ".ENV"), content: "x" });
    expect(JSON.parse(run.stdout).hookSpecificOutput).toMatchObject({
      permissionDecision: "deny",
      permissionDecisionReason:
        "bloqueado: .ENV é protegido - .env*, marca/ e fotos ficam fora do Claude (PRD §8)",
    });
  });

  it("judges a path outside the project as given", () => {
    const outside = temp("hooks-fora-");
    const marca = join(outside, "marca", "a.ts").replaceAll("\\", "/");
    const denied = pre("Write", { file_path: marca });
    expect(JSON.parse(denied.stdout).hookSpecificOutput).toMatchObject({
      permissionDecision: "deny",
      permissionDecisionReason: `bloqueado: ${marca} é protegido - .env*, marca/ e fotos ficam fora do Claude (PRD §8)`,
    });
    const allowed = pre("Write", { file_path: join(outside, "a.ts") });
    expect(allowed).toEqual({ code: 0, stdout: "", stderr: "" });
  });

  it("only traces when LEAFEN_HOOKS_TRACE is set and guards when it is not", () => {
    const trace = join(temp("hooks-trace-"), "trace.txt");
    const input = {
      hook_event_name: "PreToolUse",
      tool_name: "Write",
      tool_input: { file_path: join(root, ".env") },
    };
    const traced = hook("escrita", input, { LEAFEN_HOOKS_TRACE: trace });
    expect(traced).toEqual({ code: 0, stdout: "", stderr: "" });
    expect(readFileSync(trace, "utf8")).toBe("escrita\n");
    const env = { ...process.env };
    delete env.LEAFEN_HOOKS_TRACE;
    const run = spawnSync(process.execPath, [cli, "escrita"], {
      cwd: root,
      input: JSON.stringify(input),
      encoding: "utf8",
      env: { ...env, CLAUDE_PROJECT_DIR: root },
    });
    expect(JSON.parse(run.stdout).hookSpecificOutput.permissionDecision).toBe(
      "deny",
    );
  });

  it("prints nothing and exits 0 for an allowed path", () => {
    for (const [tool, path] of [
      ["Write", "app/page.tsx"],
      ["Edit", ".env.example"],
      ["MultiEdit", "app/marca.ts"],
    ]) {
      const run = pre(tool, { file_path: join(root, path) });
      expect(run, path).toEqual({ code: 0, stdout: "", stderr: "" });
    }
  });
});

describe("sessao", () => {
  it("prints STATE.md exactly", () => {
    const dir = temp("hooks-sessao-");
    const state = "# Estado\n\n| AD-001 | decisão | ação |\n\núltima linha";
    write(dir, ".specs/STATE.md", state);
    const run = hook(
      "sessao",
      { hook_event_name: "SessionStart", source: "startup" },
      { CLAUDE_PROJECT_DIR: dir },
    );
    expect(run).toEqual({ code: 0, stdout: state, stderr: "" });
  });

  it("puts every active sessão decision of the repository's STATE.md under the hook limit", () => {
    const state = readFileSync(join(root, ".specs", "STATE.md"), "utf8");
    const run = hook("sessao", {
      hook_event_name: "SessionStart",
      source: "compact",
    });
    expect(run.code).toBe(0);
    expect(run.stdout.length).toBeLessThan(10_000);
    expect(run.stdout).not.toContain("omitidas");
    const active = state
      .split(/\r?\n/)
      .filter((l) => l.startsWith("| AD-") && l.includes("| active |"))
      .map((l) => l.split(/(?<!\\)\|/).map((cell) => cell.trim()));
    const session = active.filter((cells) => cells[6] === "sessão");
    expect(session.length).toBeGreaterThan(0);
    expect(
      active.every((cells) => ["sessão", "plano"].includes(cells[6])),
    ).toBe(true);
    for (const [, id] of session) expect(run.stdout, id).toContain(`| ${id} |`);
  });

  it("prints nothing without STATE.md", () => {
    const dir = temp("hooks-sessao-");
    const run = hook(
      "sessao",
      { hook_event_name: "SessionStart", source: "resume" },
      { CLAUDE_PROJECT_DIR: dir },
    );
    expect(run).toEqual({ code: 0, stdout: "", stderr: "" });
  });
});

describe("prepare", () => {
  it("sets core.hooksPath to .githooks in a git repository", () => {
    const dir = newRepo();
    const run = spawnSync(process.execPath, [cli, "prepare"], {
      cwd: dir,
      encoding: "utf8",
    });
    expect(run.status).toBe(0);
    expect(git(dir, "config", "--get", "core.hooksPath")).toBe(".githooks");
  });

  it("exits 0 and creates nothing without git", () => {
    const dir = temp("hooks-semgit-");
    write(dir, "package.json", "{}");
    const run = spawnSync(process.execPath, [cli, "prepare"], {
      cwd: dir,
      encoding: "utf8",
    });
    expect(run.status).toBe(0);
    expect(existsSync(join(dir, ".git"))).toBe(false);
  });
});

describe("commit-msg", () => {
  const REJECTED = [
    "atualiza coisas",
    'Revert "feat: x"',
    "fixup! feat: x",
    `feat: ${"a".repeat(95)}`,
  ];
  const ACCEPTED = "feat(hooks): bloqueio de escrita";

  function hookedRepo() {
    const dir = newRepo();
    git(dir, "config", "core.hooksPath", join(root, ".githooks"));
    write(dir, "a.txt", "a\n");
    git(dir, "add", ".");
    git(dir, "commit", "-q", "--no-verify", "-m", "chore: início");
    return dir;
  }

  function attempt(dir: string, message: string) {
    const before = git(dir, "rev-parse", "HEAD");
    const run = tryGit(dir, "commit", "--allow-empty", "-m", message);
    const after = git(dir, "rev-parse", "HEAD");
    return { ...run, created: before !== after };
  }

  it(
    "refuses every message commitlint rejects and leaves HEAD unchanged",
    () => {
      expect(`feat: ${"a".repeat(95)}`).toHaveLength(101);
      const dir = hookedRepo();
      for (const message of REJECTED) {
        const run = attempt(dir, message);
        expect(run.code, message).not.toBe(0);
        expect(run.created, message).toBe(false);
        expect(run.output, message).toMatch(/\[[a-z-]+\]/);
      }
    },
    SLOW,
  );

  it(
    "creates a commit with a conventional message",
    () => {
      const dir = hookedRepo();
      const run = attempt(dir, ACCEPTED);
      expect(run.code).toBe(0);
      expect(run.created).toBe(true);
      expect(git(dir, "log", "-1", "--format=%s")).toBe(ACCEPTED);
    },
    SLOW,
  );

  it(
    "gives the same verdict as pnpm commits for every message",
    () => {
      const messages = [...REJECTED, ACCEPTED];
      const hooked = hookedRepo();
      const hookVerdicts = messages.map((m) => attempt(hooked, m).created);

      const plain = newRepo();
      write(plain, "a.txt", "a\n");
      git(plain, "add", ".");
      git(plain, "commit", "-q", "-m", "chore: início");
      const ciVerdicts = messages.map((message) => {
        const base = git(plain, "rev-parse", "HEAD");
        git(plain, "commit", "-q", "--allow-empty", "-m", message);
        const head = git(plain, "rev-parse", "HEAD");
        const run = spawnSync(
          process.execPath,
          [join(root, "scripts", "commits.ts"), base, head],
          { cwd: plain, encoding: "utf8" },
        );
        return run.status === 0;
      });

      expect(hookVerdicts).toEqual([false, false, false, false, true]);
      expect(hookVerdicts).toEqual(ciVerdicts);
    },
    SLOW,
  );

  it(
    "gives the same verdict as pnpm commits for messages with # lines",
    () => {
      const messages = [
        `feat: x\n\n# ${"n".repeat(110)}`,
        "#wip\n\nfeat: x",
        "feat: x\n\n# nota curta",
      ];
      const hooked = hookedRepo();
      const hookVerdicts = messages.map((m) => attempt(hooked, m).created);
      const plain = newRepo();
      write(plain, "a.txt", "a\n");
      git(plain, "add", ".");
      git(plain, "commit", "-q", "-m", "chore: início");
      const ciVerdicts = messages.map((message) => {
        const base = git(plain, "rev-parse", "HEAD");
        git(plain, "commit", "-q", "--allow-empty", "-m", message);
        const head = git(plain, "rev-parse", "HEAD");
        return (
          spawnSync(
            process.execPath,
            [join(root, "scripts", "commits.ts"), base, head],
            { cwd: plain, encoding: "utf8" },
          ).status === 0
        );
      });
      expect(hookVerdicts).toEqual([false, false, true]);
      expect(hookVerdicts).toEqual(ciVerdicts);

      const before = git(hooked, "rev-parse", "HEAD");
      const editor = spawnSync("git", ["commit", "--allow-empty"], {
        cwd: hooked,
        encoding: "utf8",
        env: { ...process.env, GIT_EDITOR: 'sed -i "1s/^/feat: editor/"' },
      });
      expect(editor.status, `${editor.stdout}${editor.stderr}`).toBe(0);
      expect(git(hooked, "rev-parse", "HEAD")).not.toBe(before);
      expect(git(hooked, "log", "-1", "--format=%B")).toBe("feat: editor");
    },
    SLOW,
  );

  it(
    "lets a merge commit with git's default message through",
    () => {
      const dir = hookedRepo();
      git(dir, "switch", "-q", "-c", "feature/x");
      write(dir, "b.txt", "b\n");
      git(dir, "add", ".");
      git(dir, "commit", "-q", "-m", "feat: b");
      git(dir, "switch", "-q", "develop");
      write(dir, "c.txt", "c\n");
      git(dir, "add", ".");
      git(dir, "commit", "-q", "-m", "feat: c");
      git(dir, "switch", "-q", "feature/x");
      const run = tryGit(dir, "merge", "--no-ff", "--no-edit", "develop");
      expect(run.code, run.output).toBe(0);
      expect(git(dir, "log", "-1", "--format=%s")).toBe(
        "Merge branch 'develop' into feature/x",
      );
      expect(git(dir, "log", "-1", "--format=%P").split(" ")).toHaveLength(2);
    },
    SLOW,
  );
});

type Calls = { gates: number; gh: string[][] };

function fakeDeps(
  gatesCode = 0,
  output = "biome: ok\ntsc: ok\nvitest: ok\nplaywright: ok\n",
  gh: GhResult = {
    code: 0,
    stdout: "https://github.com/dona/repo/pull/7\n",
    stderr: "",
  },
): EndOfTurnDeps & { calls: Calls } {
  const calls: Calls = { gates: 0, gh: [] };
  return {
    calls,
    gates: () => {
      calls.gates++;
      return { code: gatesCode, output };
    },
    gh: (args) => {
      calls.gh.push(args);
      return gh;
    },
  };
}

const END = { hook_event_name: "Stop", stop_hook_active: false };

function codeRepo(): string {
  const dir = newRepo();
  write(dir, ".gitignore", "ignorado/\n");
  write(dir, "app/page.tsx", "export const a = 1;\n");
  write(dir, "docs/x.md", "# x\n");
  write(dir, ".specs/features/x/plan.md", "# plano\n");
  write(dir, ".specs/features/x/verify.py", "print(1)\n");
  git(dir, "add", ".");
  git(dir, "commit", "-q", "-m", "chore: início");
  return dir;
}

function greenRepo(): string {
  const dir = codeRepo();
  const deps = fakeDeps(0);
  expect(endOfTurn(dir, END, deps)).toBeNull();
  expect(deps.calls.gates).toBe(1);
  return dir;
}

describe("fim", () => {
  it(
    "runs the gates for each change outside md",
    () => {
      const changes: Record<string, (dir: string) => void> = {
        "tsx changed": (d) => write(d, "app/page.tsx", "export const a = 2;\n"),
        "untracked ts": (d) => write(d, "app/novo.ts", "export const n = 1;\n"),
        "md and tsx": (d) => {
          write(d, "docs/x.md", "# y\n");
          write(d, "app/page.tsx", "export const a = 3;\n");
        },
        "specs py": (d) =>
          write(d, ".specs/features/x/verify.py", "print(2)\n"),
        "tracked file deleted": (d) => rmSync(join(d, "app/page.tsx")),
      };
      for (const [name, change] of Object.entries(changes)) {
        const dir = greenRepo();
        change(dir);
        const deps = fakeDeps(0);
        endOfTurn(dir, END, deps);
        expect(deps.calls.gates, name).toBe(1);
      }
    },
    SLOW,
  );

  it(
    "runs the gates with no green state recorded",
    () => {
      const dir = codeRepo();
      const deps = fakeDeps(0);
      endOfTurn(dir, END, deps);
      expect(deps.calls.gates).toBe(1);
    },
    SLOW,
  );

  it(
    "skips the gates when only md changed or the content is the green one",
    () => {
      const cases: Record<string, (dir: string) => void> = {
        "nothing changed": () => {},
        "only plan.md": (d) =>
          write(d, ".specs/features/x/plan.md", "# plano novo\n"),
        "new md only": (d) => write(d, "docs/novo.md", "# novo\n"),
        "ignored file": (d) =>
          write(d, "ignorado/a.ts", "export const i = 1;\n"),
        "reverted to green": (d) => {
          write(d, "app/page.tsx", "export const a = 9;\n");
          write(d, "app/page.tsx", "export const a = 1;\n");
        },
      };
      for (const [name, change] of Object.entries(cases)) {
        const dir = greenRepo();
        change(dir);
        const deps = fakeDeps(0);
        expect(endOfTurn(dir, END, deps), name).toBeNull();
        expect(deps.calls.gates, name).toBe(0);
      }

      const dir = greenRepo();
      write(dir, "app/page.tsx", "export const a = 5;\n");
      endOfTurn(dir, END, fakeDeps(0));
      git(dir, "commit", "-q", "-am", "feat: a 5");
      const deps = fakeDeps(0);
      endOfTurn(dir, END, deps);
      expect(deps.calls.gates, "green content committed").toBe(0);
    },
    SLOW,
  );

  it("lets the turn end outside a git work tree", () => {
    const dir = temp("hooks-semgit-");
    write(dir, "a.ts", "export const a = 1;\n");
    const deps = fakeDeps(1);
    expect(endOfTurn(dir, END, deps)).toBeNull();
    expect(deps.calls.gates).toBe(0);
  });

  it(
    "blocks again while the gates stay red with stop_hook_active",
    () => {
      const dir = codeRepo();
      const red = "biome: ok\ntsc: ok\nvitest: falhou\nplaywright: ok\n";
      const first = endOfTurn(dir, END, fakeDeps(1, red));
      expect(first?.decision).toBe("block");
      expect(first?.reason).toContain("vitest: falhou");
      const deps = fakeDeps(1, red);
      const second = endOfTurn(dir, { ...END, stop_hook_active: true }, deps);
      expect(deps.calls.gates).toBe(1);
      expect(second?.decision).toBe("block");
      expect(second?.reason).toContain("vitest: falhou");
    },
    SLOW,
  );

  it(
    "records the green state and skips the gates on the next turn",
    () => {
      const dir = codeRepo();
      write(dir, "app/page.tsx", "export const a = 7;\n");
      expect(endOfTurn(dir, END, fakeDeps(0))).toBeNull();
      const stateFile = join(
        dir,
        git(dir, "rev-parse", "--git-path", "leafen-hooks-verde.json"),
      );
      expect(existsSync(stateFile)).toBe(true);
      expect(stateFile.replaceAll("\\", "/")).toContain("/.git/");
      const deps = fakeDeps(0);
      expect(endOfTurn(dir, END, deps)).toBeNull();
      expect(deps.calls.gates).toBe(0);
    },
    SLOW,
  );

  it(
    "lets the turn end without gates while background work is pending",
    () => {
      for (const pending of [
        { background_tasks: [{ id: "t1", type: "shell", status: "running" }] },
        { session_crons: [{ id: "c1", schedule: "0 9 * * *" }] },
      ]) {
        const { dir } = planRepo();
        approvePlan(dir);
        write(dir, "app/page.tsx", "export const a = 2;\n");
        const deps = fakeDeps(1);
        expect(endOfTurn(dir, { ...END, ...pending }, deps)).toBeNull();
        expect(deps.calls.gates).toBe(0);
        expect(deps.calls.gh).toEqual([]);
        expect(git(dir, "branch", "--show-current")).toBe("develop");
      }
    },
    SLOW,
  );
});

const PLAN = ".specs/features/f0-hooks/plan.md";
const APPROVED = '**Approved**: 2026-12-07 - user: "aprovado"';

/** A bare origin with develop, a clone of it, and a helper to push from a second clone. */
function planRepo() {
  const base = temp("hooks-plano-");
  const origin = join(base, "origin.git");
  git(base, "init", "-q", "--bare", "-b", "develop", origin);
  const seed = join(base, "seed");
  git(base, "clone", "-q", "-c", "core.autocrlf=false", origin, seed);
  for (const d of [seed]) {
    git(d, "config", "user.name", "Semente");
    git(d, "config", "user.email", "semente@example.com");
    git(d, "config", "core.autocrlf", "false");
  }
  write(seed, "app/page.tsx", "export const a = 1;\n");
  write(seed, PLAN, "# Plano\n\n## Problem\n");
  write(seed, ".specs/STATE.md", "# Estado\n");
  write(seed, "README.md", "# r\n");
  git(seed, "add", ".");
  git(seed, "commit", "-q", "-m", "chore: início");
  git(seed, "push", "-q", "origin", "develop");
  const dir = join(base, "clone");
  git(base, "clone", "-q", "-c", "core.autocrlf=false", origin, dir);
  git(dir, "config", "user.name", "Dona Teste");
  git(dir, "config", "user.email", "dona@example.com");
  git(dir, "config", "core.autocrlf", "false");
  return { dir, origin, seed };
}

function approvePlan(dir: string) {
  write(dir, PLAN, `# Plano\n\n${APPROVED}\n\n## Problem\n`);
  write(dir, ".specs/STATE.md", "# Estado\n\n| AD-032 | x |\n");
  write(dir, ".design/f0-fundacao.md", "# Desenho\n");
  write(dir, "docs/ROADMAP.md", "# Roadmap\n");
}

function snapshot(dir: string) {
  return {
    branch: git(dir, "branch", "--show-current"),
    head: git(dir, "rev-parse", "HEAD"),
    status: git(dir, "status", "--porcelain", "-uall"),
    branches: git(dir, "branch", "--list"),
  };
}

describe("plano", () => {
  it(
    "opens the plan PR from the fetched origin/develop with the plan files",
    () => {
      const { dir, seed } = planRepo();
      write(seed, "README.md", "# r novo\n");
      git(seed, "commit", "-q", "-am", "docs: readme");
      git(seed, "push", "-q", "origin", "develop");
      const ahead = git(seed, "rev-parse", "HEAD");

      approvePlan(dir);
      const deps = fakeDeps(0);
      const out = endOfTurn(dir, END, deps);

      expect(git(dir, "branch", "--show-current")).toBe(
        "feature/f0-plano-hooks",
      );
      expect(git(dir, "rev-parse", "HEAD~1")).toBe(ahead);
      expect(git(dir, "log", "-1", "--format=%B")).toBe(
        "docs(specs): plano aprovado de f0-hooks",
      );
      expect(
        git(dir, "show", "--name-only", "--format=", "HEAD").split("\n").sort(),
      ).toEqual([
        ".design/f0-fundacao.md",
        ".specs/STATE.md",
        PLAN,
        "docs/ROADMAP.md",
      ]);
      expect(git(dir, "status", "--porcelain", "-uall")).toBe("");
      expect(
        git(dir, "ls-remote", "--heads", "origin", "feature/f0-plano-hooks"),
      ).toContain(git(dir, "rev-parse", "HEAD"));
      expect(deps.calls.gh).toHaveLength(1);
      const args = deps.calls.gh[0];
      expect(args.slice(0, 6)).toEqual([
        "pr",
        "create",
        "--base",
        "develop",
        "--head",
        "feature/f0-plano-hooks",
      ]);
      expect(args[args.indexOf("--title") + 1]).toBe(
        "docs(specs): plano aprovado de f0-hooks",
      );
      const body = args[args.indexOf("--body") + 1];
      expect(body).toContain(PLAN);
      expect(body).toContain(APPROVED);
      expect(out).toEqual({
        systemMessage:
          "PR do plano aberto: https://github.com/dona/repo/pull/7",
      });
    },
    SLOW,
  );

  it(
    "creates nothing while the gates are red",
    () => {
      const { dir } = planRepo();
      approvePlan(dir);
      write(dir, "app/page.tsx", "export const a = 2;\n");
      const before = snapshot(dir);
      const deps = fakeDeps(1, "vitest: falhou\n");
      const out = endOfTurn(dir, END, deps);
      expect(out?.decision).toBe("block");
      expect(deps.calls.gh).toEqual([]);
      expect(snapshot(dir)).toEqual(before);
    },
    SLOW,
  );

  it(
    "opens no PR for a template or pending Approved line",
    () => {
      for (const line of [
        '**Approved**: <written when the user approves - YYYY-MM-DD - user: "their words">',
        "**Approved**: pending",
      ]) {
        const { dir } = planRepo();
        write(dir, PLAN, `# Plano\n\n${line}\n\n## Problem\n`);
        const before = snapshot(dir);
        const deps = fakeDeps(0);
        expect(endOfTurn(dir, END, deps), line).toBeNull();
        expect(deps.calls.gh, line).toEqual([]);
        expect(snapshot(dir), line).toEqual(before);
      }
    },
    SLOW,
  );

  it(
    "does nothing when the Approved line is already at HEAD",
    () => {
      const { dir } = planRepo();
      write(dir, PLAN, `# Plano\n\n${APPROVED}\n\n## Problem\n`);
      git(dir, "commit", "-q", "-am", "docs(specs): plano");
      git(dir, "push", "-q", "origin", "develop");
      write(
        dir,
        PLAN,
        `# Plano\n\n${APPROVED}\n\n## Problem\n\nChanges underneath\n`,
      );
      const before = snapshot(dir);
      const deps = fakeDeps(0);
      expect(endOfTurn(dir, END, deps)).toBeNull();
      expect(deps.calls.gh).toEqual([]);
      expect(snapshot(dir)).toEqual(before);
    },
    SLOW,
  );

  it(
    "does not open with a change outside the plan paths",
    () => {
      const { dir } = planRepo();
      approvePlan(dir);
      write(dir, "app/page.tsx", "export const a = 2;\n");
      const before = snapshot(dir);
      const deps = fakeDeps(0);
      const out = endOfTurn(dir, END, deps);
      expect(out?.decision).toBeUndefined();
      expect(out?.systemMessage).toMatch(/^PR do plano não aberto: /);
      expect(out?.systemMessage).toContain("app/page.tsx");
      expect(deps.calls.gh).toEqual([]);
      expect(snapshot(dir)).toEqual(before);
    },
    SLOW,
  );

  it(
    "does not open with HEAD ahead of origin/develop",
    () => {
      const { dir } = planRepo();
      write(dir, "README.md", "# local\n");
      git(dir, "commit", "-q", "-am", "docs: local");
      approvePlan(dir);
      const before = snapshot(dir);
      const deps = fakeDeps(0);
      const out = endOfTurn(dir, END, deps);
      expect(out?.systemMessage).toMatch(/^PR do plano não aberto: /);
      expect(deps.calls.gh).toEqual([]);
      expect(snapshot(dir)).toEqual(before);
    },
    SLOW,
  );

  it(
    "does not open when the branch exists locally or on origin",
    () => {
      const local = planRepo();
      git(local.dir, "branch", "feature/f0-plano-hooks");
      approvePlan(local.dir);
      const beforeLocal = snapshot(local.dir);
      const depsLocal = fakeDeps(0);
      const outLocal = endOfTurn(local.dir, END, depsLocal);
      expect(outLocal?.systemMessage).toMatch(/^PR do plano não aberto: /);
      expect(outLocal?.systemMessage).toContain("feature/f0-plano-hooks");
      expect(depsLocal.calls.gh).toEqual([]);
      expect(snapshot(local.dir)).toEqual(beforeLocal);

      const remote = planRepo();
      git(
        remote.seed,
        "push",
        "-q",
        "origin",
        "develop:feature/f0-plano-hooks",
      );
      approvePlan(remote.dir);
      const beforeRemote = snapshot(remote.dir);
      const depsRemote = fakeDeps(0);
      const outRemote = endOfTurn(remote.dir, END, depsRemote);
      expect(outRemote?.systemMessage).toMatch(/^PR do plano não aberto: /);
      expect(outRemote?.systemMessage).toContain("feature/f0-plano-hooks");
      expect(depsRemote.calls.gh).toEqual([]);
      expect(snapshot(remote.dir)).toEqual(beforeRemote);
    },
    SLOW,
  );

  it(
    "keeps the commit and reports when the push fails",
    () => {
      const { dir, origin } = planRepo();
      const preReceive = join(origin, "hooks", "pre-receive");
      writeFileSync(
        preReceive,
        "#!/bin/sh\necho recusado pela origem >&2\nexit 1\n",
      );
      chmodSync(preReceive, 0o755);
      approvePlan(dir);
      const deps = fakeDeps(0);
      const out = endOfTurn(dir, END, deps);
      expect(out?.systemMessage).toMatch(/^PR do plano não aberto: /);
      expect(out?.systemMessage).toContain("recusado pela origem");
      expect(git(dir, "branch", "--show-current")).toBe(
        "feature/f0-plano-hooks",
      );
      expect(git(dir, "log", "-1", "--format=%s")).toBe(
        "docs(specs): plano aprovado de f0-hooks",
      );
      expect(deps.calls.gh).toEqual([]);

      const next = fakeDeps(0);
      const head = git(dir, "rev-parse", "HEAD");
      expect(endOfTurn(dir, END, next)).toBeNull();
      expect(next.calls.gh).toEqual([]);
      expect(git(dir, "rev-parse", "HEAD")).toBe(head);
    },
    SLOW,
  );

  it(
    "reports when gh fails and does not retry",
    () => {
      const { dir } = planRepo();
      approvePlan(dir);
      const deps = fakeDeps(0, undefined, {
        code: 1,
        stdout: "",
        stderr: "GraphQL: sem permissão (createPullRequest)\n",
      });
      const out = endOfTurn(dir, END, deps);
      expect(out?.systemMessage).toBe(
        "PR do plano não aberto: GraphQL: sem permissão (createPullRequest)",
      );
      expect(deps.calls.gh).toHaveLength(1);
      expect(git(dir, "log", "-1", "--format=%s")).toBe(
        "docs(specs): plano aprovado de f0-hooks",
      );

      const next = fakeDeps(0);
      expect(endOfTurn(dir, END, next)).toBeNull();
      expect(next.calls.gh).toEqual([]);
    },
    SLOW,
  );

  it(
    "commits as the clone's user with a conventional message and only creates the PR",
    async () => {
      const { dir } = planRepo();
      approvePlan(dir);
      const deps = fakeDeps(0);
      endOfTurn(dir, END, deps);
      expect(git(dir, "log", "-1", "--format=%an <%ae>|%cn <%ce>")).toBe(
        "Dona Teste <dona@example.com>|Dona Teste <dona@example.com>",
      );
      const message = git(dir, "log", "-1", "--format=%B");
      expect((await lintMessage(message)).ok).toBe(true);
      expect(deps.calls.gh).toHaveLength(1);
      const args = deps.calls.gh[0];
      expect(args.slice(0, 2)).toEqual(["pr", "create"]);
      for (const forbidden of ["merge", "issue", "--label", "-l", "--draft"]) {
        expect(args, forbidden).not.toContain(forbidden);
      }
      expect(read(dir, PLAN)).toContain(APPROVED);
    },
    SLOW,
  );
});
