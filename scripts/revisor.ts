// CLI do workflow `revisor`: lê o GitHub, chama as regras de revisor-lib.ts e age no resultado.
// Cada comando imprime `revisor: <ação> - <motivo>` e escreve as saídas do step em $GITHUB_OUTPUT.
// Roda copiado de develop para $RUNNER_TEMP, nunca do checkout de um PR.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  runUrl as buildRunUrl,
  type CiRun,
  HUMAN_LABEL,
  planPaths,
} from "./implementador-lib.ts";
import {
  afterReview,
  choosePlan,
  decidePublish,
  decideReview,
  dispatchAccepted,
  dispatchRequest,
  foldComments,
  handoffComment,
  implementadorActive,
  logLine,
  type Mode,
  parseFindings,
  type ReviewPayload,
  type ReviewRecord,
  type RevisorPr,
  reviewCount,
  reviewPayload,
  reviewPrompt,
  WAIT_LIMIT_MS,
  WAIT_MS,
} from "./revisor-lib.ts";

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`falta a variável ${name}`);
  return value;
};

const repo = env("GITHUB_REPOSITORY");
const api = process.env.GITHUB_API_URL ?? "https://api.github.com";
const runUrl = buildRunUrl(
  process.env.GITHUB_SERVER_URL ?? "https://github.com",
  repo,
  env("GITHUB_RUN_ID"),
);
const temp = () => env("RUNNER_TEMP");
const workdir = () => join(temp(), "revisor");

// biome-ignore lint/suspicious/noExplicitAny: JSON da API REST do GitHub, lido campo a campo
type Json = Record<string, any>;

/** Chamada à API que devolve a resposta como veio, sem lançar. */
function call(method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(`${api}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env("GH_TOKEN")}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function request(
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> {
  const response = await call(method, path, body);
  if (!response.ok && response.status !== 404) {
    throw new Error(
      `${method} ${path}: ${response.status} ${await response.text()}`,
    );
  }
  return response;
}

/** GET que devolve null em 404. */
async function get(path: string): Promise<Json | null> {
  const response = await request("GET", path);
  return response.status === 404 ? null : response.json();
}

/** GET paginado de uma lista (ou do campo `key` de cada página). */
async function getAll(path: string, key?: string): Promise<Json[]> {
  const items: Json[] = [];
  for (let page = 1; ; page++) {
    const sep = path.includes("?") ? "&" : "?";
    const data = await get(`${path}${sep}per_page=100&page=${page}`);
    const batch: Json[] = (key ? data?.[key] : data) ?? [];
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

function output(values: Record<string, string>): void {
  const file = env("GITHUB_OUTPUT");
  for (const [name, value] of Object.entries(values)) {
    const delimiter = `EOF_${randomBytes(16).toString("hex")}`;
    appendFileSync(file, `${name}<<${delimiter}\n${value}\n${delimiter}\n`);
  }
}

function say(action: string, reason: string): void {
  console.log(logLine(action, reason));
}

const comment = (issue: number, body: string) =>
  request("POST", `/repos/${repo}/issues/${issue}/comments`, { body });
const addLabel = (issue: number) =>
  request("POST", `/repos/${repo}/issues/${issue}/labels`, {
    labels: [HUMAN_LABEL],
  });

async function pullRequest(number: number): Promise<RevisorPr | null> {
  const pr = await get(`/repos/${repo}/pulls/${number}`);
  if (!pr) return null;
  const commits = await getAll(`/repos/${repo}/pulls/${number}/commits`);
  return {
    number: pr.number,
    state: pr.state,
    merged: Boolean(pr.merged_at),
    author: pr.user.login,
    base: pr.base.ref,
    headRepo: pr.head.repo?.full_name ?? null,
    headRef: pr.head.ref,
    headSha: pr.head.sha,
    labels: pr.labels.map((l: Json) => l.name),
    commits: commits.map((c) => ({
      sha: c.sha,
      author: c.author?.login ?? null,
    })),
    body: pr.body ?? "",
  };
}

async function reviews(number: number): Promise<ReviewRecord[]> {
  return (await getAll(`/repos/${repo}/pulls/${number}/reviews`)).map((r) => ({
    id: r.id,
    user: r.user?.login ?? "",
    commitId: r.commit_id ?? "",
    state: r.state,
  }));
}

const toRun = (r: Json): CiRun => ({
  id: r.id,
  name: r.name,
  headSha: r.head_sha,
  event: r.event,
  status: r.status,
  conclusion: r.conclusion,
  updatedAt: r.updated_at,
  createdAt: r.created_at,
});

/** Execuções do implementador na fila ou rodando, pelo título (`run-name`). */
async function implementadorRuns(): Promise<
  { status: string; title: string }[]
> {
  const runs: { status: string; title: string }[] = [];
  for (const status of [
    "queued",
    "in_progress",
    "waiting",
    "pending",
    "requested",
  ]) {
    const page = await getAll(
      `/repos/${repo}/actions/workflows/implementador.yml/runs?status=${status}`,
      "workflow_runs",
    );
    runs.push(
      ...page.map((r) => ({ status: r.status, title: r.display_title })),
    );
  }
  return runs;
}

async function issueTitle(headRef: string): Promise<string | null> {
  const match = /^feature\/issue-(\d+)$/.exec(headRef);
  if (!match) return null;
  const issue = await get(`/repos/${repo}/issues/${match[1]}`);
  return issue && !issue.pull_request ? issue.title : null;
}

/** O PR da execução de CI: o que o GitHub liga a ela (o de base develop antes), ou o aberto com o commit. */
async function prOf(workflowRun: Json): Promise<number | undefined> {
  const linked: Json[] = workflowRun.pull_requests ?? [];
  const chosen = linked.find((p) => p.base?.ref === "develop") ?? linked.at(0);
  if (chosen) return chosen.number;
  const pulls = await getAll(
    `/repos/${repo}/commits/${workflowRun.head_sha}/pulls`,
  );
  return pulls.find((p) => p.state === "open")?.number;
}

async function decisao(): Promise<void> {
  const event = JSON.parse(readFileSync(env("GITHUB_EVENT_PATH"), "utf8"));
  const eventRun = toRun(event.workflow_run);
  const number = await prOf(event.workflow_run);
  if (!number) {
    say("skip", `nenhum PR aberto com ${eventRun.headSha}`);
    output({ action: "skip" });
    return;
  }
  const deadline = Date.now() + WAIT_LIMIT_MS;
  for (;;) {
    const pr = await pullRequest(number);
    const sha = pr?.headSha ?? eventRun.headSha;
    const runs = (
      await getAll(
        `/repos/${repo}/actions/runs?event=pull_request&head_sha=${sha}`,
        "workflow_runs",
      )
    ).map(toRun);
    const decision = decideReview({
      pr,
      eventRun,
      runs,
      reviews: pr ? await reviews(pr.number) : [],
      implementadorActive: pr
        ? implementadorActive(await implementadorRuns(), {
            pr: pr.number,
            headRef: pr.headRef,
            issueTitle: await issueTitle(pr.headRef),
          })
        : false,
      waitedOut: Date.now() > deadline,
    });
    say(decision.action, decision.reason);
    if (decision.action === "wait") {
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
      continue;
    }
    if (decision.action === "revisao-humano") {
      await addLabel(number);
      await comment(number, decision.comment);
    }
    if (decision.action !== "review" || !pr) {
      output({ action: decision.action });
      return;
    }
    const plan = await choosePlan(pr.body, async (ref, path) => {
      const file = await get(
        `/repos/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`,
      );
      return file && file.type === "file"
        ? Buffer.from(file.content, "base64").toString("utf8")
        : null;
    });
    say("plano", plan ? plan.path : "nenhum: só o AGENTS.md");
    output({
      action: "review",
      mode: decision.mode,
      pr: String(pr.number),
      sha: decision.sha,
      number: String(decision.number),
      plan: plan?.path ?? "",
    });
    return;
  }
}

/** No checkout de develop, antes do checkout do PR: copia o plano e escreve o prompt. */
function prepara(): void {
  const dir = workdir();
  mkdirSync(dir, { recursive: true });
  const planPath = process.env.PLAN ?? "";
  let plan: { path: string; copy: string } | null = null;
  if (planPath) {
    if (planPaths(planPath)[0] !== planPath) {
      throw new Error(`PLAN não é um caminho de plano: ${planPath}`);
    }
    const copy = join(dir, "plan.md");
    copyFileSync(planPath, copy);
    plan = { path: planPath, copy };
  }
  const prompt = reviewPrompt({
    pr: Number(env("PR")),
    sha: env("SHA"),
    number: Number(env("NUMBER")),
    judge: join(dir, "the-judge", "SKILL.md"),
    agents: join(dir, "AGENTS.md"),
    plan,
    findings: join(dir, "findings.json"),
  });
  say(
    "prompt",
    `revisão ${env("NUMBER")} do PR #${env("PR")} em ${env("SHA")}`,
  );
  output({ prompt });
}

/** Depois do agente, sempre: quanto ele rodou, como terminou e o findings.json que deixou. */
function resultado(): void {
  const dir = workdir();
  const startFile = join(dir, "inicio");
  const start = existsSync(startFile)
    ? Number(readFileSync(startFile, "utf8").trim())
    : Number.NaN;
  const seconds = Number.isFinite(start)
    ? String(Math.floor(Date.now() / 1000) - start)
    : "";
  const findingsFile = join(dir, "findings.json");
  const findings = existsSync(findingsFile)
    ? readFileSync(findingsFile, "utf8")
    : "";
  const outcome = process.env.AGENT_OUTCOME ?? "";
  say("agente", `${outcome || "sem resultado"} em ${seconds || "?"} s`);
  output({ outcome, seconds, findings });
}

/** Roda o review_gate.py da the-judge (copiado de develop) sobre o findings.json. */
function gate(findings: string): number {
  const file = join(temp(), "findings.json");
  writeFileSync(file, findings);
  const result = spawnSync("python3", [join(temp(), "review_gate.py"), file], {
    encoding: "utf8",
  });
  if (result.stdout) console.log(result.stdout.trimEnd());
  if (result.stderr) console.error(result.stderr.trimEnd());
  return result.status ?? 1;
}

/** Posta a review; com 422 nas âncoras, posta de novo com os comentários no corpo. */
async function postReview(
  number: number,
  payload: ReviewPayload,
): Promise<Json> {
  const path = `/repos/${repo}/pulls/${number}/reviews`;
  let response = await call("POST", path, payload);
  if (response.status === 422 && payload.comments.length > 0) {
    console.log(
      `revisor: âncoras recusadas (${await response.text()}); posta sem comentários na linha`,
    );
    response = await call("POST", path, foldComments(payload));
  }
  if (!response.ok) {
    throw new Error(
      `POST ${path}: ${response.status} ${await response.text()}`,
    );
  }
  return response.json();
}

async function handoff(number: number, sha: string, reason: string) {
  const body = handoffComment({ sha, reason, runUrl });
  say(HUMAN_LABEL, body);
  await addLabel(number);
  await comment(number, body);
}

async function publica(): Promise<void> {
  const number = Number(env("PR"));
  const sha = env("SHA");
  const mode = env("MODE") as Mode;
  const findingsText = process.env.FINDINGS ?? "";
  const seconds = Number.parseInt(process.env.AGENT_SECONDS ?? "", 10);
  const parsed = parseFindings(findingsText);
  const decision = decidePublish({
    agentOutcome: process.env.AGENT_OUTCOME ?? "",
    agentSeconds: Number.isFinite(seconds) ? seconds : null,
    findingsText,
    gateExit: parsed ? gate(findingsText) : null,
    pr: await pullRequest(number),
    sha,
  });
  if (decision.action === "skip") {
    say("skip", decision.reason);
    return;
  }
  if (decision.action === "handoff") {
    await handoff(number, sha, decision.reason);
    return;
  }
  const payload = reviewPayload({
    findings: decision.findings,
    mode,
    sha,
    plan: process.env.PLAN || null,
  });
  let posted: Json;
  try {
    posted = await postReview(number, payload);
  } catch (error) {
    await handoff(number, sha, "falhou");
    throw error;
  }
  say("review", `${payload.event} ${posted.html_url ?? posted.id}`);
  const count = reviewCount(await reviews(number));
  const after = afterReview({
    mode,
    number: count,
    verdict: decision.findings.verdict,
  });
  if (after.action === "dispatch") {
    const { path, body } = dispatchRequest(repo, number, posted.id);
    const response = await call("POST", path, body);
    if (!dispatchAccepted(response.status)) {
      throw new Error(
        `despacho do implementador recusado: ${response.status} ${await response.text()}`,
      );
    }
    say(
      "dispatch",
      `rodada do implementador para a review ${posted.id} (revisão ${count})`,
    );
    return;
  }
  if (after.action === "revisao-humano") {
    say(HUMAN_LABEL, after.comment);
    await addLabel(number);
    await comment(number, after.comment);
    return;
  }
  say("ok", `revisão ${count} no modo ${mode}: nada a despachar`);
}

const commands: Record<string, () => Promise<void> | void> = {
  decisao,
  prepara,
  resultado,
  publica,
};

const command = commands[process.argv[2] ?? ""];
if (!command) {
  console.error(`uso: node revisor.ts <${Object.keys(commands).join("|")}>`);
  process.exit(2);
}
await command();
