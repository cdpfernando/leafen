import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  realpathSync,
} from "node:fs";
import { join, relative } from "node:path";
import {
  cleanCommitMessage,
  endOfTurn,
  isInsideProject,
  isProtected,
  projectPath,
  protectedReason,
  sessionContext,
} from "./hooks-lib.ts";

// Um comando por hook: os quatro do Claude Code em .claude/settings.json (sessao, escrita, formato,
// fim), o commit-msg do git em .githooks/ e o prepare do pnpm install. As regras ficam em
// scripts/hooks-lib.ts.

type ToolInput = { file_path?: string; notebook_path?: string };
type HookInput = {
  cwd?: string;
  tool_name?: string;
  tool_input?: ToolInput;
  stop_hook_active?: boolean;
  background_tasks?: unknown[];
  session_crons?: unknown[];
};

const CLAUDE_EVENTS = new Set(["sessao", "escrita", "formato", "fim"]);

function readInput(): HookInput {
  try {
    return JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return {};
  }
}

const [event, arg] = process.argv.slice(2);

if (process.env.LEAFEN_HOOKS_TRACE && CLAUDE_EVENTS.has(event)) {
  // Modo de prova (critério 17): registra que o hook rodou e não faz mais nada.
  appendFileSync(process.env.LEAFEN_HOOKS_TRACE, `${event}\n`);
  process.exit(0);
}

const input: HookInput = CLAUDE_EVENTS.has(event) ? readInput() : {};
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();

switch (event) {
  case "sessao": {
    const state = join(projectDir, ".specs", "STATE.md");
    if (existsSync(state)) {
      process.stdout.write(sessionContext(readFileSync(state, "utf8")));
    }
    process.exit(0);
    break;
  }

  case "escrita": {
    const path = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
    if (path) {
      const shown = projectPath(projectDir, path);
      if (isProtected(shown)) {
        process.stdout.write(
          JSON.stringify({
            hookSpecificOutput: {
              hookEventName: "PreToolUse",
              permissionDecision: "deny",
              permissionDecisionReason: protectedReason(shown),
            },
          }),
        );
      }
    }
    process.exit(0);
    break;
  }

  case "formato": {
    const path = input.tool_input?.file_path;
    const biome = join(projectDir, "node_modules/@biomejs/biome/bin/biome");
    if (!path || !isInsideProject(projectDir, path) || !existsSync(biome)) {
      process.exit(0);
    }
    const run = spawnSync(
      process.execPath,
      [
        biome,
        "check",
        "--write",
        "--error-on-warnings",
        "--files-ignore-unknown=true",
        "--no-errors-on-unmatched",
        "--colors=off",
        projectPath(projectDir, path),
      ],
      { cwd: projectDir, encoding: "utf8" },
    );
    if (run.status === 0) process.exit(0);
    process.stderr.write(`${run.stdout ?? ""}${run.stderr ?? ""}`);
    process.exit(2);
    break;
  }

  case "fim": {
    const output = endOfTurn(projectDir, input, {
      gates: () => {
        const run = spawnSync("pnpm gates 2>&1", {
          cwd: projectDir,
          shell: true,
          encoding: "utf8",
          maxBuffer: 64 * 1024 * 1024,
          env: { ...process.env, NO_COLOR: "1" },
        });
        return { code: run.status ?? 1, output: run.stdout ?? "" };
      },
      gh: (args) => {
        const run = spawnSync("gh", args, {
          cwd: projectDir,
          encoding: "utf8",
        });
        return {
          code: run.status ?? 1,
          stdout: run.stdout ?? "",
          stderr: run.stderr ?? String(run.error ?? ""),
        };
      },
    });
    if (output) process.stdout.write(JSON.stringify(output));
    process.exit(0);
    break;
  }

  case "commit-msg": {
    const merging = spawnSync("git", [
      "rev-parse",
      "-q",
      "--verify",
      "MERGE_HEAD",
    ]);
    if (merging.status === 0) process.exit(0);
    const { lintMessage } = await import("./commits-lib.ts");
    const result = await lintMessage(
      cleanCommitMessage(readFileSync(arg, "utf8")),
    );
    if (result.ok) process.exit(0);
    for (const p of result.problems) {
      console.error(`commit-msg: falhou [${p.rule}] ${p.message}`);
    }
    console.error(
      "commit-msg: a mensagem não segue Conventional Commits (commitlint.config.js); o commit não foi criado.",
    );
    process.exit(1);
    break;
  }

  case "prepare": {
    // Liga o commit-msg no clone (AD-027); fora de um repositório git, como no build do Railway, não faz nada.
    const top = spawnSync("git", ["rev-parse", "--show-toplevel"], {
      encoding: "utf8",
    });
    if (top.error || top.status !== 0) process.exit(0);
    const here = realpathSync.native(process.cwd());
    if (relative(realpathSync.native(top.stdout.trim()), here) !== "") {
      process.exit(0);
    }
    const set = spawnSync("git", ["config", "core.hooksPath", ".githooks"], {
      stdio: "inherit",
    });
    process.exit(set.status ?? 1);
    break;
  }

  default:
    console.error(
      "uso: node scripts/hooks.ts <sessao|escrita|formato|fim|commit-msg|prepare>",
    );
    process.exit(2);
}
