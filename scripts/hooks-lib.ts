import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { GATES } from "./gates-lib.ts";
import { APPROVAL_LINE } from "./implementador-lib.ts";

// As regras dos hooks locais (PRD §8): o que é protegido da escrita, quando o fim de turno roda os
// gates, e o PR do plano aprovado. scripts/hooks.ts liga cada evento a estas funções.

const PHOTO_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "heic",
  "heif",
  "tif",
  "tiff",
  "raw",
  "dng",
  "cr2",
  "cr3",
  "nef",
  "arw",
]);

/**
 * `.env*` except `.env.example`, anything under a `marca` directory, and the photo extensions
 * (AD-029), in any case: on a case-insensitive disk `.ENV` is `.env`.
 */
export function isProtected(path: string): boolean {
  const parts = path
    .replaceAll("\\", "/")
    .toLowerCase()
    .split("/")
    .filter(Boolean);
  const name = parts.at(-1) ?? "";
  if (name.startsWith(".env") && name !== ".env.example") return true;
  if (parts.slice(0, -1).includes("marca")) return true;
  const dot = name.lastIndexOf(".");
  return dot >= 0 && PHOTO_EXTENSIONS.has(name.slice(dot + 1));
}

export function protectedReason(path: string): string {
  return `bloqueado: ${path} é protegido - .env*, marca/ e fotos ficam fora do Claude (PRD §8)`;
}

/** The path relative to the project, or null when it is the project itself or outside it. */
function relativeInside(projectDir: string, path: string): string | null {
  const rel = relative(projectDir, resolve(projectDir, path));
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel) ? rel : null;
}

/** The path relative to the project, with `/`; a path outside the project stays as given. */
export function projectPath(projectDir: string, path: string): string {
  return (relativeInside(projectDir, path) ?? path).replaceAll("\\", "/");
}

export function isInsideProject(projectDir: string, path: string): boolean {
  return relativeInside(projectDir, path) !== null;
}

/** Claude Code replaces a hook output of 10 000 characters or more with a file path and a preview. */
export const HOOK_OUTPUT_LIMIT = 10_000;

/**
 * What the `SessionStart` hook prints (AD-047): the whole `STATE.md` when it fits under the hook
 * output limit; otherwise the `active` decisions whose Scope is not `plano`, with ID and Decision
 * only, the newest that fit, and how many `plano` decisions were left in the file.
 */
export function sessionContext(state: string): string {
  if (state.length < HOOK_OUTPUT_LIMIT) return state;
  const active = state
    .split(/\r?\n/)
    .filter((line) => line.startsWith("| AD-"))
    .map((line) => line.split(/(?<!\\)\|/).map((cell) => cell.trim()))
    .filter((cells) => cells[4] === "active");
  const rows = active
    .filter((cells) => cells[6] !== "plano")
    .map((cells) => `| ${cells[1]} | ${cells[2]} |`);
  const plan = active.length - rows.length;
  const render = (kept: string[], omitted: number) =>
    [
      `Decisões ativas de escopo \`sessão\` de .specs/STATE.md, só ID e decisão: o arquivo inteiro tem ${state.length} caracteres, acima do limite de saída de um hook. O Rationale e as decisões substituídas estão em .specs/STATE.md.`,
      ...(plan
        ? [
            `${plan} decisões ativas de escopo \`plano\` ficaram em .specs/STATE.md: leia-as antes de planejar ou de mexer na área delas.`,
          ]
        : []),
      ...(omitted
        ? [
            `${omitted} decisões ativas mais antigas omitidas; leia .specs/STATE.md.`,
          ]
        : []),
      "",
      "| ID | Decision |",
      "| --- | --- |",
      ...kept,
      "",
    ].join("\n");
  for (let omitted = 0; omitted < rows.length; omitted++) {
    const text = render(rows.slice(omitted), omitted);
    if (text.length < HOOK_OUTPUT_LIMIT) return text;
  }
  return render([], rows.length);
}

/** `f0-hooks` → `feature/f0-plano-hooks`; `retencao` → `feature/plano-retencao`. */
export function planBranch(feature: string): string {
  const match = /^(f\d+)-(.+)$/.exec(feature);
  return match
    ? `feature/${match[1]}-plano-${match[2]}`
    : `feature/plano-${feature}`;
}

/** Lines of a real approval, `**Approved**: YYYY-MM-DD - user: "..."`, as the implementador reads them. */
const approvedLines = (text: string) =>
  text.split(/\r?\n/).filter((line) => APPROVAL_LINE.test(line));

/** The first approval line of the plan that the plan at HEAD (null: not at HEAD) lacks. */
export function newlyApproved(
  current: string,
  atHead: string | null,
): string | null {
  const before = new Set(atHead === null ? [] : approvedLines(atHead));
  return approvedLines(current).find((line) => !before.has(line)) ?? null;
}

/**
 * The message as git will store it. From the editor git adds a comment block that quotes `'#'` in
 * every language, or a scissors line with `-v`, and strips `#` lines; from `-m` or `-F` it keeps
 * them, so the message is linted as written, as the `commits` check reads it.
 */
export function cleanCommitMessage(raw: string): string {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const scissors = lines.findIndex((l) => /^# -+ >8 -+$/.test(l));
  const fromEditor =
    scissors >= 0 || lines.some((l) => l.startsWith("#") && l.includes("'#'"));
  if (!fromEditor) return lines.join("\n");
  const kept = (scissors >= 0 ? lines.slice(0, scissors) : lines)
    .filter((l) => !l.startsWith("#"))
    .join("\n");
  return kept.endsWith("\n") ? kept : `${kept}\n`;
}

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
const GATE_LINE = new RegExp(
  `^(${GATES.map((g) => g.name).join("|")}): (ok|falhou)$`,
);

/** Every `<gate>: ok|falhou` line of the run, then its last 80 lines. */
export function blockReason(output: string): string {
  const lines = output
    .replace(ANSI, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n+$/, "")
    .split("\n");
  const tail = lines.slice(-80);
  return [
    "pnpm gates saiu vermelho: corrija antes de encerrar o turno.",
    "",
    ...lines.filter((l) => GATE_LINE.test(l)),
    "",
    `Últimas ${tail.length} linhas da saída de pnpm gates:`,
    ...tail,
  ].join("\n");
}

export type Fingerprint = Record<string, string>;

/** True when no green state is recorded, or a file not ending in `.md` differs from it. */
export function needsGates(
  current: Fingerprint,
  green: Fingerprint | null,
): boolean {
  if (green === null) return true;
  const keys = new Set([...Object.keys(current), ...Object.keys(green)]);
  for (const key of keys) if (current[key] !== green[key]) return true;
  return false;
}

type Run = { code: number; stdout: string; stderr: string };

function run(cwd: string, command: string, args: string[]): Run {
  const r = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return {
    code: r.status ?? 1,
    stdout: r.stdout ?? "",
    stderr: r.stderr ?? String(r.error ?? ""),
  };
}

const git = (cwd: string, ...args: string[]) => run(cwd, "git", args);

function gitOut(cwd: string, ...args: string[]): string {
  const r = git(cwd, ...args);
  if (r.code !== 0) throw new Error(r.stderr.trim());
  return r.stdout;
}

/** Hash of every tracked or unignored file of the clone whose name does not end in `.md`. */
export function contentFingerprint(cwd: string): Fingerprint {
  const listed = gitOut(
    cwd,
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
  );
  const files = [...new Set(listed.split("\0").filter(Boolean))]
    .filter((f) => !f.endsWith(".md"))
    .sort();
  const print: Fingerprint = {};
  for (const file of files) {
    try {
      print[file] = createHash("sha256")
        .update(readFileSync(join(cwd, file)))
        .digest("hex");
    } catch {
      // apagado do disco ou diretório: fica fora, como um arquivo que não existe
    }
  }
  return print;
}

const greenFile = (cwd: string) =>
  resolve(
    cwd,
    gitOut(cwd, "rev-parse", "--git-path", "leafen-hooks-verde.json").trim(),
  );

function readGreen(cwd: string): Fingerprint | null {
  try {
    return JSON.parse(readFileSync(greenFile(cwd), "utf8"));
  } catch {
    return null;
  }
}

export type GatesResult = { code: number; output: string };
export type GhResult = { code: number; stdout: string; stderr: string };
export type EndOfTurnDeps = {
  gates: () => GatesResult;
  gh: (args: string[]) => GhResult;
};
export type StopInput = {
  stop_hook_active?: boolean;
  background_tasks?: unknown[];
  session_crons?: unknown[];
};
export type StopOutput = {
  decision?: "block";
  reason?: string;
  systemMessage?: string;
};

/** The `Stop` hook: gates when the content changed since the last green, then the plan PR. */
export function endOfTurn(
  cwd: string,
  input: StopInput,
  deps: EndOfTurnDeps,
): StopOutput | null {
  if (input.background_tasks?.length || input.session_crons?.length) {
    return null;
  }
  if (git(cwd, "rev-parse", "--is-inside-work-tree").code !== 0) return null;

  const current = contentFingerprint(cwd);
  if (needsGates(current, readGreen(cwd))) {
    const gates = deps.gates();
    if (gates.code !== 0) {
      return { decision: "block", reason: blockReason(gates.output) };
    }
    writeFileSync(greenFile(cwd), JSON.stringify(current));
  }

  const messages = openApprovedPlans(cwd, deps);
  return messages.length ? { systemMessage: messages.join("\n") } : null;
}

/** Paths `git status` reports as changed, new or removed, relative to the repository root. */
function changedPaths(cwd: string): string[] {
  const entries = gitOut(
    cwd,
    "status",
    "--porcelain=v1",
    "-z",
    "--untracked-files=all",
  )
    .split("\0")
    .filter(Boolean);
  const paths: string[] = [];
  for (let i = 0; i < entries.length; i++) {
    const status = entries[i].slice(0, 2);
    paths.push(entries[i].slice(3));
    if (status[0] === "R" || status[0] === "C") paths.push(entries[++i]);
  }
  return paths;
}

const inPlanScope = (path: string, feature: string) =>
  path.startsWith(`.specs/features/${feature}/`) ||
  path === ".specs/STATE.md" ||
  path.startsWith(".design/") ||
  path.startsWith("docs/");

function openApprovedPlans(cwd: string, deps: EndOfTurnDeps): string[] {
  const changed = changedPaths(cwd);
  const messages: string[] = [];
  for (const plan of changed) {
    const match = /^\.specs\/features\/([^/]+)\/plan\.md$/.exec(plan);
    if (!match || !existsSync(join(cwd, plan))) continue;
    const atHead = git(cwd, "show", `HEAD:${plan}`);
    const line = newlyApproved(
      readFileSync(join(cwd, plan), "utf8"),
      atHead.code === 0 ? atHead.stdout : null,
    );
    if (line)
      messages.push(openPlanPr(cwd, match[1], plan, line, changed, deps));
  }
  return messages;
}

const notOpened = (why: string) => `PR do plano não aberto: ${why.trim()}`;

function openPlanPr(
  cwd: string,
  feature: string,
  plan: string,
  approved: string,
  changed: string[],
  deps: EndOfTurnDeps,
): string {
  const outside = changed.filter((p) => !inPlanScope(p, feature));
  if (outside.length) {
    return notOpened(`há mudanças fora do plano: ${outside.join(", ")}`);
  }
  const fetch = git(cwd, "fetch", "origin");
  if (fetch.code !== 0) return notOpened(fetch.stderr);
  const ahead = git(cwd, "rev-list", "--count", "origin/develop..HEAD");
  if (ahead.code !== 0) return notOpened(ahead.stderr);
  if (Number(ahead.stdout.trim()) > 0) {
    return notOpened(
      `o HEAD tem ${ahead.stdout.trim()} commit(s) que não estão em origin/develop`,
    );
  }
  const branch = planBranch(feature);
  if (
    git(cwd, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`)
      .code === 0
  ) {
    return notOpened(`a branch ${branch} já existe neste clone`);
  }
  const remote = git(
    cwd,
    "ls-remote",
    "--exit-code",
    "--heads",
    "origin",
    branch,
  );
  if (remote.code === 0)
    return notOpened(`a branch ${branch} já existe em origin`);
  if (remote.code !== 2) return notOpened(remote.stderr);

  const switched = git(
    cwd,
    "switch",
    "--no-track",
    "-c",
    branch,
    "origin/develop",
  );
  if (switched.code !== 0) return notOpened(switched.stderr);
  const message = `docs(specs): plano aprovado de ${feature}`;
  const added = git(cwd, "--literal-pathspecs", "add", "-A", "--", ...changed);
  if (added.code !== 0) return notOpened(added.stderr);
  const committed = git(cwd, "commit", "-q", "-m", message);
  if (committed.code !== 0) {
    return notOpened(`${committed.stdout}${committed.stderr}`);
  }
  const pushed = git(cwd, "push", "-u", "origin", branch);
  if (pushed.code !== 0) return notOpened(pushed.stderr);

  const body = [
    `Plano aprovado: \`${plan}\``,
    "",
    `> ${approved}`,
    "",
    "Aberto pelo hook de fim de turno (AD-031). O merge é do dono; a issue com `ia` vem depois do merge em `develop` (AD-013).",
  ].join("\n");
  const pr = deps.gh([
    "pr",
    "create",
    "--base",
    "develop",
    "--head",
    branch,
    "--title",
    message,
    "--body",
    body,
  ]);
  if (pr.code !== 0) return notOpened(pr.stderr || pr.stdout);
  const url = pr.stdout.trim().split("\n").at(-1) ?? "";
  return `PR do plano aberto: ${url}`;
}
