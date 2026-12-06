// CLI do workflow `implementador`: lê o GitHub, chama as regras de implementador-lib.ts e age no
// resultado. Cada comando imprime `implementador: <ação> - <motivo>` e escreve as saídas do step em
// $GITHUB_OUTPUT. Roda copiado de develop para $RUNNER_TEMP, nunca do checkout de um PR.
import { randomBytes } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  afterIssueRun,
  afterRound,
  agentBranch,
  runUrl as buildRunUrl,
  type CiRun,
  decideCiRound,
  decideEntry,
  decideReviewRound,
  HUMAN_LABEL,
  issuePrompt,
  type PullRequest,
  type Review,
  roundMarker,
  roundPrompt,
  roundsDone,
} from "./implementador-lib.ts";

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
const event = JSON.parse(readFileSync(env("GITHUB_EVENT_PATH"), "utf8"));

// biome-ignore lint/suspicious/noExplicitAny: JSON da API REST do GitHub, lido campo a campo
type Json = Record<string, any>;

async function request(
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env("GH_TOKEN")}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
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
  console.log(`implementador: ${action} - ${reason}`);
}

const comment = (issue: number, body: string) =>
  request("POST", `/repos/${repo}/issues/${issue}/comments`, { body });
const addLabel = (issue: number) =>
  request("POST", `/repos/${repo}/issues/${issue}/labels`, {
    labels: [HUMAN_LABEL],
  });

async function openPrFrom(branch: string): Promise<{ url: string } | null> {
  const owner = repo.split("/")[0];
  const pulls = await getAll(
    `/repos/${repo}/pulls?state=open&head=${encodeURIComponent(`${owner}:${branch}`)}`,
  );
  return pulls[0] ? { url: pulls[0].html_url } : null;
}

async function pullRequest(number: number): Promise<PullRequest | null> {
  const pr = await get(`/repos/${repo}/pulls/${number}`);
  if (!pr) return null;
  const commits = await getAll(`/repos/${repo}/pulls/${number}/commits`);
  return {
    number: pr.number,
    state: pr.state,
    author: pr.user.login,
    headRef: pr.head.ref,
    headSha: pr.head.sha,
    labels: pr.labels.map((l: Json) => l.name),
    createdAt: pr.created_at,
    commits: commits.map((c) => ({
      sha: c.sha,
      author: c.author?.login ?? null,
    })),
  };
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
  prNumbers: (r.pull_requests ?? []).map((p: Json) => p.number),
});

/** Uma execução de `issues` do implementador para a issue da branch `feature/issue-<N>` ainda roda. */
async function issueRunActive(headRef: string): Promise<boolean> {
  const match = /^feature\/issue-(\d+)$/.exec(headRef);
  if (!match) return false;
  const issue = await get(`/repos/${repo}/issues/${match[1]}`);
  if (!issue) return false;
  for (const status of ["queued", "in_progress", "waiting", "pending"]) {
    const runs = await getAll(
      `/repos/${repo}/actions/workflows/implementador.yml/runs?event=issues&status=${status}`,
      "workflow_runs",
    );
    if (runs.some((r) => r.display_title === issue.title)) return true;
  }
  return false;
}

async function entrada(): Promise<void> {
  const issue = event.issue;
  const branch = agentBranch(issue.number);
  const decision = await decideEntry({
    issue: issue.number,
    body: issue.body ?? "",
    labels: (issue.labels ?? []).map((l: Json) => l.name),
    readPlan: async (ref, path) => {
      const file = await get(
        `/repos/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`,
      );
      return file && file.type === "file"
        ? Buffer.from(file.content, "base64").toString("utf8")
        : null;
    },
    openPr: await openPrFrom(branch),
    branchExists:
      (await get(`/repos/${repo}/git/ref/heads/${branch}`)) !== null,
  });
  say(decision.action, decision.reason);
  if (decision.action !== "run") {
    await comment(issue.number, decision.comment);
    output({ action: decision.action });
    return;
  }
  if (decision.removeLabel) {
    await request(
      "DELETE",
      `/repos/${repo}/issues/${issue.number}/labels/${HUMAN_LABEL}`,
    );
  }
  if (decision.deleteBranch) {
    await request("DELETE", `/repos/${repo}/git/refs/heads/${branch}`);
    console.log(`implementador: branch ${branch} sem PR aberto apagada`);
  }
  output({
    action: "run",
    branch,
    plan: decision.plan,
    prompt: issuePrompt({
      issue: issue.number,
      title: issue.title,
      body: issue.body ?? "",
      plan: decision.plan,
    }),
  });
}

async function depoisDaIssue(): Promise<void> {
  const issue = event.issue.number;
  const result = afterIssueRun({
    agentOutcome: env("AGENT_OUTCOME"),
    openPr: await openPrFrom(agentBranch(issue)),
    runUrl,
  });
  say(result.addLabel ? HUMAN_LABEL : "pr-aberto", result.comment);
  if (result.addLabel) await addLabel(issue);
  await comment(issue, result.comment);
}

const WAIT_MS = 30_000;
const WAIT_LIMIT_MS = 70 * 60_000;

async function rodadaDeCi(): Promise<void> {
  const eventRun = toRun(event.workflow_run);
  let number: number | undefined =
    event.workflow_run.pull_requests?.[0]?.number;
  if (!number) {
    const pulls = await getAll(
      `/repos/${repo}/commits/${eventRun.headSha}/pulls`,
    );
    number = pulls.find((p) => p.state === "open")?.number;
  }
  if (!number) {
    say("skip", `nenhum PR aberto com ${eventRun.headSha}`);
    output({ action: "skip" });
    return;
  }
  const deadline = Date.now() + WAIT_LIMIT_MS;
  for (;;) {
    const pr = await pullRequest(number);
    if (!pr) {
      say("skip", `PR #${number} não existe`);
      output({ action: "skip" });
      return;
    }
    const runs = (
      await getAll(
        `/repos/${repo}/actions/runs?event=pull_request&branch=${encodeURIComponent(pr.headRef)}`,
        "workflow_runs",
      )
    ).map(toRun);
    const comments = (
      await getAll(`/repos/${repo}/issues/${pr.number}/comments`)
    ).map((c) => ({ user: c.user?.login ?? "", body: c.body ?? "" }));
    const decision = decideCiRound({
      pr,
      eventRun,
      runs,
      roundsDone: roundsDone(comments),
      issueRunActive: await issueRunActive(pr.headRef),
      waitedOut: Date.now() > deadline,
    });
    say(decision.action, decision.reason);
    if (decision.action === "wait") {
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
      continue;
    }
    if (decision.action === "revisao-humano") {
      await addLabel(pr.number);
      await comment(pr.number, decision.comment);
    }
    if (decision.action !== "round") {
      output({ action: decision.action });
      return;
    }
    const dir = join(env("RUNNER_TEMP"), "logs-ci");
    mkdirSync(dir, { recursive: true });
    const logs: string[] = [];
    for (const run of decision.failed) {
      const jobs = await getAll(
        `/repos/${repo}/actions/runs/${run.id}/jobs`,
        "jobs",
      );
      for (const job of jobs.filter((j) => j.conclusion === "failure")) {
        const response = await request(
          "GET",
          `/repos/${repo}/actions/jobs/${job.id}/logs`,
        );
        const file = join(dir, `${run.name}-${job.id}.log`);
        writeFileSync(file, await response.text());
        logs.push(file);
      }
    }
    output({
      action: "round",
      pr: String(pr.number),
      sha: decision.sha,
      branch: pr.headRef,
      prompt: roundPrompt({
        kind: "ci",
        pr: pr.number,
        branch: pr.headRef,
        logs,
      }),
    });
    return;
  }
}

async function rodadaDeRevisao(): Promise<void> {
  const inputs = {
    pr: String(event.inputs?.pr ?? ""),
    review_id: String(event.inputs?.review_id ?? ""),
  };
  const numeric = /^[1-9]\d*$/;
  const valid = numeric.test(inputs.pr) && numeric.test(inputs.review_id);
  const pr = valid ? await pullRequest(Number(inputs.pr)) : null;
  let review: Review | null = null;
  if (valid && pr) {
    const data = await get(
      `/repos/${repo}/pulls/${pr.number}/reviews/${inputs.review_id}`,
    );
    if (data) {
      review = {
        id: data.id,
        pr: Number(String(data.pull_request_url).split("/").at(-1)),
        user: data.user?.login ?? "",
        body: data.body ?? "",
      };
    }
  }
  const decision = decideReviewRound({ inputs, pr, review });
  say(decision.action, decision.reason);
  if (decision.action !== "round" || !pr || !review) {
    output({ action: decision.action });
    return;
  }
  const comments = (
    await getAll(
      `/repos/${repo}/pulls/${pr.number}/reviews/${review.id}/comments`,
    )
  ).map((c) => ({
    path: c.path,
    line: c.line ?? c.original_line ?? null,
    body: c.body,
  }));
  output({
    action: "round",
    pr: String(pr.number),
    branch: pr.headRef,
    head: pr.headSha,
    prompt: roundPrompt({
      kind: "review",
      pr: pr.number,
      branch: pr.headRef,
      review: { id: review.id, body: review.body, comments },
    }),
  });
}

/** O marcador de uma rodada de CI, logo antes do agente; numa rodada de revisão não há SHA. */
async function marcaRodada(): Promise<void> {
  const sha = process.env.SHA ?? "";
  if (!sha) return;
  const pr = Number(env("PR"));
  await comment(pr, roundMarker(sha));
  say("marcador", roundMarker(sha));
}

async function depoisDaRodada(): Promise<void> {
  const pr = Number(env("PR"));
  const headBefore = process.env.HEAD_BEFORE ?? "";
  const result = afterRound({
    agentOutcome: env("AGENT_OUTCOME"),
    runUrl,
    review: headBefore
      ? {
          headBefore,
          headAfter:
            (await get(`/repos/${repo}/pulls/${pr}`))?.head?.sha ?? null,
        }
      : undefined,
  });
  if (!result) {
    say("ok", `rodada do PR #${pr} terminou com success`);
    return;
  }
  say(HUMAN_LABEL, result.comment);
  await addLabel(pr);
  await comment(pr, result.comment);
}

const commands: Record<string, () => Promise<void>> = {
  entrada,
  "depois-da-issue": depoisDaIssue,
  rodada: () =>
    process.env.GITHUB_EVENT_NAME === "workflow_dispatch"
      ? rodadaDeRevisao()
      : rodadaDeCi(),
  "marca-rodada": marcaRodada,
  "depois-da-rodada": depoisDaRodada,
};

const command = commands[process.argv[2] ?? ""];
if (!command) {
  console.error(
    `uso: node implementador.ts <${Object.keys(commands).join("|")}>`,
  );
  process.exit(2);
}
await command();
