// Regras do workflow `revisor` (.github/workflows/revisor.yml), sem I/O: o CLI em
// scripts/revisor.ts lê o GitHub, chama estas funções e age no resultado.
import {
  AGENT_LOGIN,
  CI_CHECKS,
  type CiRun,
  HUMAN_LABEL,
  PLAN_REF,
  planPaths,
  REVIEWER_LOGIN,
} from "./implementador-lib.ts";

export const OWNER_LOGIN = "cdpfernando";
export const REPOSITORY = "cdpfernando/leafen";
export const BASE = "develop";
export const MAX_REVIEWS = 3;
/** O limite do agente revisor, em segundos (o `timeout-minutes: 30` do step). */
export const AGENT_LIMIT_SECONDS = 30 * 60;
export const WAIT_MS = 30_000;
export const WAIT_LIMIT_MS = 70 * 60_000;

export const VERDICTS = ["APPROVE", "COMMENT", "REQUEST_CHANGES"] as const;
export type Verdict = (typeof VERDICTS)[number];
export type Mode = "laço" | "comentário";

export const WAIT_EXPIRED =
  "A revisão esperou 70 minutos sem que o Implementador terminasse neste PR. Precisa de revisão humana.";
export const LOOP_CLOSED =
  "Laço encerrado: 3ª revisão sem aprovação. Precisa de revisão humana.";

export type RevisorPr = {
  number: number;
  state: "open" | "closed";
  merged: boolean;
  author: string;
  base: string;
  /** `owner/repo` da branch do PR; null quando o fork foi apagado. */
  headRepo: string | null;
  headRef: string;
  headSha: string;
  labels: string[];
  commits: { sha: string; author: string | null }[];
  body: string;
};

export type ReviewRecord = {
  id: number;
  user: string;
  commitId: string;
  state: string;
};

export function logLine(action: string, reason: string): string {
  return `revisor: ${action} - ${reason}`;
}

/** Uma revisão é uma review de github-actions[bot] no PR, de qualquer estado (AD-020). */
export function reviewCount(reviews: ReviewRecord[]): number {
  return reviews.filter((r) => r.user === REVIEWER_LOGIN).length;
}

/**
 * `laço`: PR de claude[bot] só com commits de claude[bot] e sem `revisao-humano`.
 * `comentário`: PR do dono, ou de claude[bot] com um commit de outro autor.
 */
export function reviewMode(
  pr: RevisorPr,
): { mode: Mode; reason?: undefined } | { mode: null; reason: string } {
  if (pr.author === OWNER_LOGIN) return { mode: "comentário" };
  if (pr.author !== AGENT_LOGIN) {
    return { mode: null, reason: `PR #${pr.number} é de ${pr.author}` };
  }
  if (pr.commits.some((c) => c.author !== AGENT_LOGIN)) {
    return { mode: "comentário" };
  }
  if (pr.labels.includes(HUMAN_LABEL)) {
    return {
      mode: null,
      reason: `PR #${pr.number} tem ${HUMAN_LABEL} e só commits de ${AGENT_LOGIN}`,
    };
  }
  return { mode: "laço" };
}

const isCiCheck = (run: CiRun) =>
  (CI_CHECKS as readonly string[]).includes(run.name) &&
  run.event === "pull_request";

/** A execução mais recente de cada check no commit; o evento vale sobre a mesma execução listada. */
function latestOn(sha: string, runs: CiRun[], eventRun: CiRun) {
  const latest = new Map<string, CiRun>();
  const byId = new Map(runs.map((r) => [r.id, r]));
  byId.set(eventRun.id, eventRun);
  for (const run of byId.values()) {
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

export type ReviewDecision =
  | { action: "skip"; reason: string }
  | { action: "wait"; reason: string }
  | { action: "revisao-humano"; comment: string; reason: string }
  | {
      action: "review";
      mode: Mode;
      sha: string;
      number: number;
      reason: string;
    };

/**
 * Uma revisão por head: só quando `gates` e `commits` terminaram em success nele, pelo evento do
 * último dos dois a terminar, e nenhuma review do Revisor o cita ainda.
 */
export function decideReview(input: {
  pr: RevisorPr | null;
  eventRun: CiRun;
  runs: CiRun[];
  reviews: ReviewRecord[];
  /** Uma execução do implementador na fila ou rodando na issue ou no PR. */
  implementadorActive: boolean;
  /** A espera já passou de 70 minutos. */
  waitedOut: boolean;
}): ReviewDecision {
  const { pr, eventRun } = input;
  const skip = (reason: string): ReviewDecision => ({ action: "skip", reason });
  if (!pr) return skip("nenhum PR aberto para a execução");
  if (pr.state !== "open") {
    return skip(`PR #${pr.number} está ${pr.merged ? "mergeado" : "fechado"}`);
  }
  if (pr.headRepo !== REPOSITORY) {
    return skip(`PR #${pr.number} vem de ${pr.headRepo ?? "um fork apagado"}`);
  }
  if (pr.base !== BASE) {
    return skip(`PR #${pr.number} é para ${pr.base}, não ${BASE}`);
  }
  const mode = reviewMode(pr);
  if (mode.mode === null) return skip(mode.reason);
  if (!isCiCheck(eventRun)) {
    return skip(`execução ${eventRun.id} não é gates nem commits de PR`);
  }
  if (eventRun.headSha !== pr.headSha) {
    return skip(`${eventRun.headSha} não é mais o head do PR #${pr.number}`);
  }
  const count = reviewCount(input.reviews);
  if (count >= MAX_REVIEWS) {
    return skip(`PR #${pr.number} já tem ${count} revisões`);
  }
  if (
    input.reviews.some(
      (r) => r.user === REVIEWER_LOGIN && r.commitId === pr.headSha,
    )
  ) {
    return skip(`${pr.headSha} já tem review do Revisor`);
  }
  const latest = latestOn(pr.headSha, input.runs, eventRun);
  const pending = CI_CHECKS.filter(
    (name) => latest.get(name)?.status !== "completed",
  );
  if (pending.length > 0) {
    return skip(
      `${pending.join(" e ")} ainda não terminou em ${pr.headSha}; a conclusão decide`,
    );
  }
  const notGreen = [...latest.values()].filter(
    (r) => r.conclusion !== "success",
  );
  if (notGreen.length > 0) {
    return skip(
      notGreen.map((r) => `${r.name} ${r.conclusion}`).join(" e ") +
        ` em ${pr.headSha}`,
    );
  }
  const decider = [...latest.values()].sort(completedOrder).at(-1);
  if (decider && decider.id !== eventRun.id) {
    return skip(`a conclusão de ${decider.name} em ${pr.headSha} decide`);
  }
  if (input.implementadorActive) {
    const reason = `o implementador ainda roda no PR #${pr.number}`;
    return input.waitedOut
      ? { action: "revisao-humano", comment: WAIT_EXPIRED, reason }
      : { action: "wait", reason };
  }
  return {
    action: "review",
    mode: mode.mode,
    sha: pr.headSha,
    number: count + 1,
    reason: `revisão ${count + 1} de ${pr.headSha} no modo ${mode.mode}`,
  };
}

export function reviewRoundTitle(pr: number): string {
  return `rodada de revisão no PR #${pr}`;
}

export function ciRoundTitle(branch: string): string {
  return `rodada de CI em ${branch}`;
}

const ACTIVE = new Set([
  "queued",
  "in_progress",
  "waiting",
  "pending",
  "requested",
]);

/**
 * Os status que o CLI pede à API, uma requisição cada por passada: `pending` é a fila de um grupo
 * de concorrência, `queued` a espera por runner, `in_progress` a execução. `waiting` (ambientes) e
 * `requested` não ocorrem no implementador; três requisições a cada 30 s ficam em 420 por 70 min.
 */
export const QUERIED_STATUSES = ["queued", "in_progress", "pending"] as const;

/** Uma execução do implementador (pelo `run-name`) ainda na fila ou rodando para o PR. */
export function implementadorActive(
  runs: { status: string; title: string }[],
  target: { pr: number; headRef: string; issueTitle: string | null },
): boolean {
  const titles = new Set([
    reviewRoundTitle(target.pr),
    ciRoundTitle(target.headRef),
  ]);
  if (target.issueTitle !== null) titles.add(target.issueTitle);
  return runs.some((r) => ACTIVE.has(r.status) && titles.has(r.title));
}

export type DecisionReaders = {
  eventRun: CiRun;
  /** O PR, lido a cada passada (o pull e os commits). */
  readPr: () => Promise<RevisorPr | null>;
  /** As execuções recentes do implementador, numa leitura só. */
  readImplementadorRuns: () => Promise<{ status: string; title: string }[]>;
  /** O título da issue de `feature/issue-<N>`; lido uma vez. */
  readIssueTitle: (headRef: string) => Promise<string | null>;
  readReviews: (pr: number) => Promise<ReviewRecord[]>;
  /** As execuções de CI (pull_request) de um commit. */
  readRuns: (sha: string) => Promise<CiRun[]>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  log: (line: string) => void;
};

/**
 * A decisão de revisão com a espera do critério 5: relê o PR e o implementador a cada 30 s, até
 * 70 min. Enquanto espera, não relê reviews nem checks (o limite de requisições do GITHUB_TOKEN
 * é por hora); relê os dois antes de agir numa decisão que não seja esperar.
 */
export async function waitForDecision(
  readers: DecisionReaders,
): Promise<{ decision: ReviewDecision; pr: RevisorPr | null }> {
  const start = readers.now();
  let issueTitle: string | null = null;
  const activeFor = async (pr: RevisorPr | null) =>
    pr !== null &&
    implementadorActive(await readers.readImplementadorRuns(), {
      pr: pr.number,
      headRef: pr.headRef,
      issueTitle,
    });
  const decideNow = async (active: boolean) => {
    const pr = await readers.readPr();
    const decision = decideReview({
      pr,
      eventRun: readers.eventRun,
      runs: pr ? await readers.readRuns(pr.headSha) : [],
      reviews: pr ? await readers.readReviews(pr.number) : [],
      implementadorActive: active,
      waitedOut: readers.now() - start > WAIT_LIMIT_MS,
    });
    readers.log(logLine(decision.action, decision.reason));
    return { decision, pr };
  };
  // A primeira passada lê tudo: um PR fechado ou um head vermelho não esperam nada.
  const first = await readers.readPr();
  if (first) issueTitle = await readers.readIssueTitle(first.headRef);
  let pr = first;
  let active = await activeFor(pr);
  for (;;) {
    const result = await decideNow(active);
    if (result.decision.action !== "wait") return result;
    pr = result.pr;
    // Enquanto o implementador roda, só as execuções dele são relidas.
    do {
      await readers.sleep(WAIT_MS);
      active = await activeFor(pr);
    } while (active && readers.now() - start <= WAIT_LIMIT_MS);
  }
}

/** O plano que a review usa: o único caminho citado no corpo, lido de develop. */
export async function choosePlan(
  body: string,
  readPlan: (ref: string, path: string) => Promise<string | null>,
): Promise<{ path: string; content: string } | null> {
  const paths = planPaths(body);
  if (paths.length !== 1) return null;
  const content = await readPlan(PLAN_REF, paths[0]);
  return content === null ? null : { path: paths[0], content };
}

const NO_PLAN =
  "O corpo do PR não cita exatamente um .specs/features/<feature>/plan.md que exista em develop";

export function reviewPrompt(input: {
  pr: number;
  sha: string;
  number: number;
  judge: string;
  agents: string;
  plan: { path: string; copy: string } | null;
  findings: string;
}): string {
  const against = input.plan
    ? `Julgue contra o AGENTS.md em ${input.agents} e contra os critérios do plano ${input.plan.path},
   cuja versão de develop está em ${input.plan.copy}. Os dois são lidos de develop: não use as versões
   que o PR traz.`
    : `${NO_PLAN}: julgue só contra o AGENTS.md em ${input.agents} (lido de develop)
   e diga isso no resumo.`;
  return `Você é o Revisor do repositório leafen, rodando no GitHub Actions.

Revise o PR #${input.pr} no commit ${input.sha}, que é o checkout atual. Esta é a revisão ${input.number}
do PR (o Revisor faz no máximo 3).

1. Siga a skill the-judge em ${input.judge}, do Step 0 ao Step 6. O revisor é \`github-actions[bot]\`:
   as reviews anteriores dele neste PR são as rodadas anteriores. Os checks \`gates\` e \`commits\`
   já terminaram em success neste commit: cite-os em "Checks run" em vez de rodá-los de novo.
2. ${against}
3. Escreva a review inteira em português do Brasil, com acentos. Os tokens de veredito \`APPROVE\`,
   \`COMMENT\` e \`REQUEST_CHANGES\`, os identificadores de código, as strings citadas e as saídas
   de ferramenta ficam literais.
4. Pare no Step 6: grave o findings.json em ${input.findings} e rode o review_gate.py até ele sair 0.
   Não rode o post_review.py (Step 7): o workflow publica a review.
5. Não publique review, não comente, não aplique labels, não faça commit e não dê push.
`;
}

export type Finding = {
  path?: string;
  line?: number | null;
  severity: string;
  body: string;
};

export type Findings = {
  verdict: Verdict;
  summary: string;
  findings: Finding[];
};

/** O findings.json da the-judge, ou null quando ele falta ou não tem a forma esperada. */
export function parseFindings(text: string | null): Findings | null {
  if (!text?.trim()) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { verdict, summary, findings } = data as Record<string, unknown>;
  if (!(VERDICTS as readonly unknown[]).includes(verdict)) return null;
  if (typeof summary !== "string" || !summary.trim()) return null;
  if (!Array.isArray(findings)) return null;
  return data as Findings;
}

export type PublishDecision =
  | { action: "skip"; reason: string }
  | { action: "handoff"; reason: "falhou" | "estourou 30 minutos" }
  | { action: "post"; findings: Findings };

/** Depois do agente: publica a review, passa para humano, ou não publica (o head mudou). */
export function decidePublish(input: {
  agentOutcome: string;
  /** Quanto o step do agente rodou; null quando não se sabe. */
  agentSeconds: number | null;
  findingsText: string | null;
  /** Saída do review_gate.py da the-judge; null quando não rodou. */
  gateExit: number | null;
  pr: RevisorPr | null;
  sha: string;
}): PublishDecision {
  const { pr, sha } = input;
  if (pr?.state !== "open") {
    return { action: "skip", reason: "o PR fechou durante a revisão" };
  }
  if (pr.headSha !== sha) {
    return {
      action: "skip",
      reason: `o head do PR #${pr.number} mudou para ${pr.headSha} durante a revisão de ${sha}`,
    };
  }
  if (input.agentOutcome !== "success") {
    const timedOut =
      input.agentSeconds !== null && input.agentSeconds >= AGENT_LIMIT_SECONDS;
    return {
      action: "handoff",
      reason: timedOut ? "estourou 30 minutos" : "falhou",
    };
  }
  const findings = parseFindings(input.findingsText);
  if (!findings || input.gateExit !== 0) {
    return { action: "handoff", reason: "falhou" };
  }
  return { action: "post", findings };
}

export function handoffComment(input: {
  sha: string;
  reason: string;
  runUrl: string;
}): string {
  return `O Revisor falhou ao revisar ${input.sha}: ${input.reason}. Execução: ${input.runUrl}. Precisa de revisão humana.`;
}

export type ReviewPayload = {
  commit_id: string;
  body: string;
  event: Verdict;
  comments: { path: string; line: number; side: "RIGHT"; body: string }[];
};

export function reviewPayload(input: {
  findings: Findings;
  mode: Mode;
  sha: string;
  plan: string | null;
}): ReviewPayload {
  const { findings, mode, plan } = input;
  const notes: string[] = [];
  if (mode === "comentário") {
    notes.push(
      `Veredito da the-judge: **${findings.verdict}**. Neste PR o Revisor só comenta, então a review sai como COMMENT.`,
    );
  }
  notes.push(
    plan
      ? `Julgado contra o AGENTS.md e ${plan}, como estão em develop.`
      : `Julgado só contra o AGENTS.md: ${NO_PLAN.slice(0, 1).toLowerCase()}${NO_PLAN.slice(1)}.`,
  );
  return {
    commit_id: input.sha,
    body: `${findings.summary.trimEnd()}\n\n---\n\n${notes.join("\n\n")}`,
    event: mode === "laço" ? findings.verdict : "COMMENT",
    comments: findings.findings
      .filter(
        (f) =>
          f.severity !== "pre-existing" &&
          typeof f.path === "string" &&
          typeof f.line === "number" &&
          f.line >= 1,
      )
      .map((f) => ({
        path: f.path as string,
        line: f.line as number,
        side: "RIGHT" as const,
        body: f.body,
      })),
  };
}

/** Quando o GitHub recusa as âncoras (422): o mesmo veredito, com os comentários no corpo. */
export function foldComments(payload: ReviewPayload): ReviewPayload {
  if (payload.comments.length === 0) return payload;
  const folded = payload.comments
    .map((c) => `- \`${c.path}:${c.line}\`: ${c.body}`)
    .join("\n");
  return {
    ...payload,
    body: `${payload.body}\n\n## Comentários na linha\n\n${folded}`,
    comments: [],
  };
}

export type AfterReview =
  | { action: "none" }
  | { action: "dispatch" }
  | { action: "revisao-humano"; comment: string };

/** No modo `laço`, revisão 1 ou 2 sem APPROVE despacha uma rodada; a 3ª encerra o laço. */
export function afterReview(input: {
  mode: Mode;
  number: number;
  verdict: Verdict;
}): AfterReview {
  if (input.mode !== "laço" || input.verdict === "APPROVE") {
    return { action: "none" };
  }
  if (input.number < MAX_REVIEWS) return { action: "dispatch" };
  return { action: "revisao-humano", comment: LOOP_CLOSED };
}

export function dispatchRequest(
  repo: string,
  pr: number,
  reviewId: number,
): {
  path: string;
  body: { ref: string; inputs: { pr: string; review_id: string } };
} {
  return {
    path: `/repos/${repo}/actions/workflows/implementador.yml/dispatches`,
    body: {
      ref: BASE,
      inputs: { pr: String(pr), review_id: String(reviewId) },
    },
  };
}

export function dispatchAccepted(status: number): boolean {
  return status === 204;
}
