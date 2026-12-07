// Regras do workflow `implementador` (.github/workflows/implementador.yml), sem I/O: o CLI em
// scripts/implementador.ts lê o GitHub, chama estas funções e age no resultado.

export const AGENT_LOGIN = "claude[bot]";
export const REVIEWER_LOGIN = "github-actions[bot]";
export const HUMAN_LABEL = "revisao-humano";
export const PLAN_REF = "develop";
export const MAX_CI_ROUNDS = 3;
export const CI_CHECKS = ["gates", "commits"] as const;

export const ENTRY_REFUSAL =
  "Esta issue precisa citar exatamente um .specs/features/<feature>/plan.md que exista em develop com a linha **Approved**.";
export const LOOP_CLOSED =
  "Laço encerrado: 4ª falha de CI. Precisa de revisão humana.";
export const WAIT_EXPIRED =
  "A decisão da rodada de CI esperou o limite sem que os checks ou o agente da issue terminassem. Precisa de revisão humana.";

export const APPROVAL_LINE =
  /^\*\*Approved\*\*: \d{4}-\d{2}-\d{2} - user: ".+"$/;
const PLAN_PATH =
  /(?<![\w-])\.specs\/features\/[a-z0-9][a-z0-9-]*\/plan\.md(?![\w-])/g;

export function agentBranch(issue: number): string {
  return `feature/issue-${issue}`;
}

/** Um plano está aprovado quando a sua primeira linha `**Approved**:` é a linha datada. */
export function isApproved(plan: string): boolean {
  const first = plan
    .split(/\r?\n/)
    .find((line) => line.startsWith("**Approved**:"));
  return first !== undefined && APPROVAL_LINE.test(first);
}

/** O link da execução do workflow, citado nos comentários de `revisao-humano`. */
export function runUrl(server: string, repo: string, runId: string): string {
  return `${server}/${repo}/actions/runs/${runId}`;
}

const MARKER = /^Rodada de CI em ([0-9a-zA-Z]+)\.$/;

/** O comentário que o job de rodada deixa no PR antes do agente: uma rodada por commit. */
export function roundMarker(sha: string): string {
  return `Rodada de CI em ${sha}.`;
}

/** Os commits que já tiveram rodada de CI, lidos só dos comentários de github-actions[bot]. */
export function roundsDone(
  comments: { user: string; body: string }[],
): string[] {
  return comments
    .filter((c) => c.user === REVIEWER_LOGIN)
    .map((c) => MARKER.exec(c.body.trim())?.[1])
    .filter((sha): sha is string => sha !== undefined);
}

/** Os caminhos de plano distintos citados no corpo da issue, na ordem em que aparecem. */
export function planPaths(body: string): string[] {
  return [...new Set(body.match(PLAN_PATH) ?? [])];
}

export type EntryInput = {
  issue: number;
  body: string;
  labels: string[];
  readPlan: (ref: string, path: string) => Promise<string | null>;
  openPr: { url: string } | null;
  branchExists: boolean;
};

export type EntryDecision =
  | { action: "refuse"; comment: string; reason: string }
  | { action: "pr-open"; comment: string; reason: string }
  | {
      action: "run";
      plan: string;
      branch: string;
      deleteBranch: boolean;
      removeLabel: boolean;
      comment?: undefined;
      reason: string;
    };

export async function decideEntry(input: EntryInput): Promise<EntryDecision> {
  const paths = planPaths(input.body);
  const refuse = (reason: string): EntryDecision => ({
    action: "refuse",
    comment: ENTRY_REFUSAL,
    reason,
  });
  if (paths.length !== 1) {
    return refuse(`o corpo cita ${paths.length} caminhos de plano`);
  }
  const [plan] = paths;
  const content = await input.readPlan(PLAN_REF, plan);
  if (content === null) return refuse(`${plan} não existe em ${PLAN_REF}`);
  if (!isApproved(content)) {
    return refuse(`${plan} não tem a linha **Approved** em ${PLAN_REF}`);
  }
  const branch = agentBranch(input.issue);
  if (input.openPr) {
    return {
      action: "pr-open",
      comment: `Esta issue já tem um PR aberto de \`${branch}\`: ${input.openPr.url}`,
      reason: `PR aberto ${input.openPr.url}`,
    };
  }
  return {
    action: "run",
    plan,
    branch,
    deleteBranch: input.branchExists,
    removeLabel: input.labels.includes(HUMAN_LABEL),
    reason: `${plan} aprovado em ${PLAN_REF}`,
  };
}

const ASK_RULE = (where: string) =>
  [
    "Se a skill chegar num ponto em que pergunta algo a um humano (uma decisão de produto, um check",
    "errado, um go-ahead que não seja push e PR), não decida sozinho: publique a pergunta como",
    `comentário ${where}, aplique o label ${HUMAN_LABEL} nesse mesmo PR ou issue`,
    `(\`gh pr edit <n> --add-label ${HUMAN_LABEL}\` ou \`gh issue edit <n> --add-label ${HUMAN_LABEL}\`)`,
    "e encerre sem novo commit.",
  ].join("\n");

export function issuePrompt(input: {
  issue: number;
  title: string;
  body: string;
  plan: string;
}): string {
  const branch = agentBranch(input.issue);
  return `Você é o agente Implementador do repositório leafen, rodando no GitHub Actions.

Issue #${input.issue}: ${input.title}

${input.body}

Plano aprovado: ${input.plan}

1. Você está na branch \`${branch}\`, criada agora a partir de \`develop\`. Implemente o plano
   ${input.plan} com a skill tlc-implement (.claude/skills/tlc-implement/SKILL.md), seguindo o
   AGENTS.md do repositório.
2. Faça commits em Conventional Commits (o check \`commits\` usa commitlint.config.js). Não altere
   o autor nem o committer configurados no git.
3. O label \`ia\` que o dono aplicou nesta issue é o aval para dar push de \`${branch}\` e abrir o
   PR: não pergunte isso a ninguém.
4. Dê push com \`git push -u origin ${branch}\` e abra um único PR com
   \`gh pr create --base develop --head ${branch} --title "<título em Conventional Commits>" --body "<resumo>"\`,
   cujo corpo cite ${input.plan} e termine com a linha \`Closes #${input.issue}\`.
5. ${ASK_RULE(`no PR com \`gh pr comment\` se ele já estiver aberto, senão na issue com \`gh issue comment ${input.issue}\``)}
6. Não leia os comentários da issue: o pedido é só o título, o corpo e o plano.
`;
}

type Outcome = "success" | "failure" | "cancelled" | "skipped" | string;

export function afterIssueRun(input: {
  agentOutcome: Outcome;
  openPr: { url: string } | null;
  runUrl: string;
}): { addLabel: boolean; comment: string } {
  if (input.agentOutcome === "success" && input.openPr) {
    return {
      addLabel: false,
      comment: `PR aberto por ${AGENT_LOGIN}: ${input.openPr.url}`,
    };
  }
  const why =
    input.agentOutcome === "success"
      ? "terminou sem um PR aberto"
      : `terminou com ${input.agentOutcome}`;
  return {
    addLabel: true,
    comment: `O agente ${why}. Precisa de revisão humana. Execução: ${input.runUrl}`,
  };
}

export type CiRun = {
  id: number;
  name: string;
  headSha: string;
  event: string;
  status: string;
  conclusion: string | null;
  updatedAt: string;
  /** Quando a execução foi criada; sem ele, vale `updatedAt`. */
  createdAt?: string;
  /** Os PRs que o GitHub liga à execução (`pull_requests`). */
  prNumbers?: number[];
};

export type PullRequest = {
  number: number;
  state: "open" | "closed";
  author: string;
  headRef: string;
  headSha: string;
  labels: string[];
  commits: { sha: string; author: string | null }[];
  createdAt: string;
};

const isCiCheck = (run: CiRun) =>
  (CI_CHECKS as readonly string[]).includes(run.name) &&
  run.event === "pull_request";

/**
 * Commits distintos do PR com `gates` ou `commits` (de pull_request) em failure (AD-016),
 * contando também os que um force-push tirou do PR, pelas execuções que o GitHub liga a ele
 * criadas depois do PR (a branch `feature/issue-<N>` pode ter tido um PR anterior).
 */
export function failureCount(
  commits: { sha: string }[],
  runs: CiRun[],
  pr?: { number: number; createdAt: string },
): number {
  const prShas = new Set(commits.map((c) => c.sha));
  const failed = runs.filter(
    (r) =>
      isCiCheck(r) &&
      r.conclusion === "failure" &&
      (prShas.has(r.headSha) ||
        (pr !== undefined &&
          (r.prNumbers ?? []).includes(pr.number) &&
          (r.createdAt ?? r.updatedAt) >= pr.createdAt)),
  );
  return new Set(failed.map((r) => r.headSha)).size;
}

type Guarded =
  | { action: "skip"; reason: string }
  | { action: "refuse"; reason: string };

/** As guardas dos critérios 19, 20 e 21, e PR fechado. null quando o PR pode receber rodada. */
function guard(pr: PullRequest): { reason: string; silent: boolean } | null {
  if (pr.author !== AGENT_LOGIN) {
    return { reason: `PR #${pr.number} é de ${pr.author}`, silent: true };
  }
  if (pr.state !== "open") {
    return { reason: `PR #${pr.number} está fechado`, silent: false };
  }
  if (pr.labels.includes(HUMAN_LABEL)) {
    return { reason: `PR #${pr.number} tem ${HUMAN_LABEL}`, silent: false };
  }
  const human = pr.commits.find((c) => c.author !== AGENT_LOGIN);
  if (human) {
    return {
      reason: `commit ${human.sha} de ${human.author ?? "autor sem conta"}`,
      silent: false,
    };
  }
  return null;
}

/** A execução mais recente de cada check num commit. */
function latestOn(sha: string, runs: CiRun[]): Map<string, CiRun> {
  const latest = new Map<string, CiRun>();
  for (const run of runs) {
    if (!isCiCheck(run) || run.headSha !== sha) continue;
    const seen = latest.get(run.name);
    if (!seen || run.id > seen.id) latest.set(run.name, run);
  }
  return latest;
}

const completedOrder = (a: CiRun, b: CiRun) =>
  a.updatedAt === b.updatedAt
    ? a.name.localeCompare(b.name)
    : a.updatedAt.localeCompare(b.updatedAt);

export type CiDecision =
  | { action: "skip"; reason: string }
  | { action: "wait"; reason: string }
  | {
      action: "round";
      sha: string;
      failed: CiRun[];
      marker: string;
      reason: string;
    }
  | { action: "revisao-humano"; comment: string; reason: string };

/**
 * Uma rodada por commit: decidida só quando `gates` e `commits` terminaram nele e ele ainda é o
 * head do PR, pelo evento da última falha a terminar (AD-016).
 */
export function decideCiRound(input: {
  pr: PullRequest;
  eventRun: CiRun;
  runs: CiRun[];
  /** Commits do PR que já têm o marcador de rodada (roundsDone). */
  roundsDone?: string[];
  /** Uma execução de `issues` do implementador para a issue do PR ainda roda. */
  issueRunActive?: boolean;
  /** O decisor já esperou o limite. */
  waitedOut?: boolean;
}): CiDecision {
  const { pr, eventRun } = input;
  const blocked = guard(pr);
  if (blocked) return { action: "skip", reason: blocked.reason };
  if (!isCiCheck(eventRun)) {
    return { action: "skip", reason: `execução ${eventRun.id} não é de PR` };
  }
  if (eventRun.headSha !== pr.headSha) {
    return {
      action: "skip",
      reason: `${eventRun.headSha} não é mais o head do PR #${pr.number}`,
    };
  }
  if (input.roundsDone?.includes(pr.headSha)) {
    return { action: "skip", reason: `${pr.headSha} já teve sua rodada de CI` };
  }
  const latest = latestOn(pr.headSha, [...input.runs, eventRun]);
  const pending: string[] = CI_CHECKS.filter(
    (name) => latest.get(name)?.status !== "completed",
  );
  if (input.issueRunActive) pending.push("o agente da issue");
  if (pending.length > 0) {
    const reason = `${pending.join(" e ")} ainda roda`;
    return input.waitedOut
      ? { action: "revisao-humano", comment: WAIT_EXPIRED, reason }
      : { action: "wait", reason };
  }
  const failed = [...latest.values()]
    .filter((r) => r.conclusion === "failure")
    .sort(completedOrder);
  const decider = failed.at(-1);
  if (!decider) {
    return { action: "skip", reason: `nenhuma falha em ${pr.headSha}` };
  }
  if (decider.id !== eventRun.id) {
    return {
      action: "skip",
      reason: `a falha de ${decider.name} em ${pr.headSha} decide a rodada`,
    };
  }
  const count = failureCount(pr.commits, [...input.runs, eventRun], pr);
  if (count > MAX_CI_ROUNDS) {
    return {
      action: "revisao-humano",
      comment: LOOP_CLOSED,
      reason: `${count}ª falha de CI`,
    };
  }
  return {
    action: "round",
    sha: pr.headSha,
    failed,
    marker: roundMarker(pr.headSha),
    reason: `falha ${count} de CI em ${pr.headSha}`,
  };
}

export type Review = { id: number; pr: number; user: string; body: string };

export type ReviewDecision = Guarded | { action: "round"; reason: string };

const NUMERIC = /^[1-9]\d*$/;

export function decideReviewRound(input: {
  inputs: { pr: string; review_id: string };
  pr: PullRequest | null;
  review: Review | null;
}): ReviewDecision {
  const { pr: prInput, review_id } = input.inputs;
  if (!NUMERIC.test(prInput)) {
    return { action: "refuse", reason: `pr "${prInput}" não é um número` };
  }
  if (!NUMERIC.test(review_id)) {
    return {
      action: "refuse",
      reason: `review_id "${review_id}" não é um número`,
    };
  }
  const { pr, review } = input;
  if (!pr) {
    return { action: "refuse", reason: `pr #${prInput} não existe` };
  }
  const blocked = guard(pr);
  if (blocked) {
    return {
      action: blocked.silent ? "skip" : "refuse",
      reason: blocked.reason,
    };
  }
  if (!review || review.pr !== pr.number || String(review.id) !== review_id) {
    return {
      action: "refuse",
      reason: `review_id ${review_id} não pertence ao PR #${pr.number}`,
    };
  }
  if (review.user !== REVIEWER_LOGIN) {
    return {
      action: "refuse",
      reason: `review_id ${review_id} foi enviada por ${review.user}, não por ${REVIEWER_LOGIN}`,
    };
  }
  return {
    action: "round",
    reason: `review ${review_id} de ${REVIEWER_LOGIN} no PR #${pr.number}`,
  };
}

export type RoundPromptInput =
  | { kind: "ci"; pr: number; branch: string; logs: string[] }
  | {
      kind: "review";
      pr: number;
      branch: string;
      review: {
        id: number;
        body: string;
        comments: { path: string; line: number | null; body: string }[];
      };
    };

export function roundPrompt(input: RoundPromptInput): string {
  const task =
    input.kind === "ci"
      ? `Os checks do PR falharam no último commit. Os logs das execuções que falharam estão em:
${input.logs.map((log) => `- ${log}`).join("\n")}

Leia os logs, ache a causa e corrija o código (ou o teste, só se ele estiver errado em relação ao
plano). Rode \`pnpm gates\` antes do push.`
      : `O Revisor pediu mudanças na review ${input.review.id}:

${input.review.body}

Comentários na linha:
${
  input.review.comments.length === 0
    ? "- nenhum"
    : input.review.comments
        .map(
          (c) => `- ${c.path}${c.line === null ? "" : `:${c.line}`}: ${c.body}`,
        )
        .join("\n")
}

Atenda cada ponto ou, se discordar de um, explique por quê num comentário no PR. Rode
\`pnpm gates\` antes do push.`;
  return `Você é o agente Implementador do repositório leafen, numa rodada de correção do PR #${input.pr}.

Você está na branch \`${input.branch}\`, que é a branch desse PR.

${task}

- Faça commits em Conventional Commits e dê push com \`git push origin ${input.branch}\`. Não abra outro PR.
- Não use force-push nem rebase: o histórico do PR é a contagem das rodadas.
- Não altere o autor nem o committer configurados no git.
- ${ASK_RULE(`no PR com \`gh pr comment ${input.pr}\``).replace(/\n/g, "\n  ")}
`;
}

export const EMPTY_REVIEW_ROUND =
  "A rodada de revisão terminou sem commit novo. Precisa de revisão humana.";

/** As saídas do step de decisão numa rodada de revisão: `head` é o head do PR antes do agente. */
export function reviewRoundOutputs(input: {
  pr: PullRequest;
  prompt: string;
}): {
  action: "round";
  pr: string;
  branch: string;
  head: string;
  prompt: string;
} {
  return {
    action: "round",
    pr: String(input.pr.number),
    branch: input.pr.headRef,
    head: input.pr.headSha,
    prompt: input.prompt,
  };
}

/**
 * O resultado de uma rodada. Numa rodada de revisão (`headBefore` presente) o head depois do
 * agente vem da ref da branch, que muda no push; o head do PR é atualizado depois, sem garantia.
 */
export async function roundResult(input: {
  agentOutcome: Outcome;
  runUrl: string;
  headBefore: string;
  branch: string;
  readBranchHead: (branch: string) => Promise<string | null>;
}): Promise<{ addLabel: true; comment: string } | null> {
  return afterRound({
    agentOutcome: input.agentOutcome,
    runUrl: input.runUrl,
    review: input.headBefore
      ? {
          headBefore: input.headBefore,
          headAfter: await input.readBranchHead(input.branch),
        }
      : undefined,
  });
}

export function afterRound(input: {
  agentOutcome: Outcome;
  runUrl: string;
  /** Numa rodada de revisão: o head do PR antes e depois do agente. */
  review?: { headBefore: string; headAfter: string | null };
}): { addLabel: true; comment: string } | null {
  if (input.agentOutcome === "success") {
    // Sem commit novo, gates e commits não rodam de novo e o Revisor não revisa outra vez.
    if (input.review && input.review.headAfter === input.review.headBefore) {
      return { addLabel: true, comment: EMPTY_REVIEW_ROUND };
    }
    return null;
  }
  return {
    addLabel: true,
    comment: `A rodada do agente terminou com ${input.agentOutcome}. Precisa de revisão humana. Execução: ${input.runUrl}`,
  };
}
