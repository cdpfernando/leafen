import { describe, expect, it } from "vitest";
import type { CiRun } from "../scripts/implementador-lib.ts";
import {
  afterReview,
  choosePlan,
  ciRoundTitle,
  type DecisionReaders,
  decidePublish,
  decideReview,
  dispatchAccepted,
  dispatchRequest,
  type Findings,
  foldComments,
  handoffComment,
  implementadorActive,
  LOOP_CLOSED,
  logLine,
  QUERIED_STATUSES,
  type ReviewRecord,
  type RevisorPr,
  reviewCount,
  reviewMode,
  reviewPayload,
  reviewPrompt,
  reviewRoundTitle,
  WAIT_EXPIRED,
  WAIT_LIMIT_MS,
  WAIT_MS,
  waitForDecision,
} from "../scripts/revisor-lib.ts";

const HEAD = "c0ffee1";
const OLD = "bead001";
const BOT = "github-actions[bot]";
const RUN_URL = "https://github.com/cdpfernando/leafen/actions/runs/42";

const pr = (over: Partial<RevisorPr> = {}): RevisorPr => ({
  number: 7,
  state: "open",
  merged: false,
  author: "claude[bot]",
  base: "develop",
  headRepo: "cdpfernando/leafen",
  headRef: "feature/issue-5",
  headSha: HEAD,
  labels: [],
  commits: [
    { sha: OLD, author: "claude[bot]" },
    { sha: HEAD, author: "claude[bot]" },
  ],
  body: "Implementa .specs/features/f2-conta/plan.md\n\nCloses #5",
  ...over,
});

let nextId = 100;
const run = (over: Partial<CiRun> = {}): CiRun => ({
  id: nextId++,
  name: "gates",
  headSha: HEAD,
  event: "pull_request",
  status: "completed",
  conclusion: "success",
  updatedAt: "2026-12-06T10:00:00Z",
  ...over,
});

const review = (over: Partial<ReviewRecord> = {}): ReviewRecord => ({
  id: 9001,
  user: BOT,
  commitId: OLD,
  state: "CHANGES_REQUESTED",
  ...over,
});

const decide = (
  over: Partial<Parameters<typeof decideReview>[0]> = {},
): ReturnType<typeof decideReview> => {
  const gates = run({ name: "gates", updatedAt: "2026-12-06T10:00:00Z" });
  const commits = run({ name: "commits", updatedAt: "2026-12-06T10:01:00Z" });
  return decideReview({
    pr: pr(),
    eventRun: commits,
    runs: [gates, commits],
    reviews: [],
    implementadorActive: false,
    waitedOut: false,
    ...over,
  });
};

describe("decideReview", () => {
  it("reviews the head when gates and commits both succeeded", () => {
    const decision = decide();
    expect(decision).toMatchObject({
      action: "review",
      mode: "laço",
      sha: HEAD,
      number: 1,
    });
  });

  it("posts nothing while the other check still runs", () => {
    const gates = run({ name: "gates", updatedAt: "2026-12-06T10:00:00Z" });
    const pending = run({
      name: "commits",
      status: "in_progress",
      conclusion: null,
    });
    expect(decide({ eventRun: gates, runs: [gates, pending] }).action).toBe(
      "skip",
    );
    const done = {
      ...pending,
      status: "completed",
      conclusion: "success",
      updatedAt: "2026-12-06T10:03:00Z",
    };
    expect(decide({ eventRun: done, runs: [gates, pending] })).toMatchObject({
      action: "review",
      sha: HEAD,
    });
  });

  it("reviews once when both checks finish in the same minute", () => {
    const gates = run({ name: "gates", updatedAt: "2026-12-06T10:00:30Z" });
    const commits = run({ name: "commits", updatedAt: "2026-12-06T10:00:30Z" });
    const actions = [gates, commits].map(
      (eventRun) => decide({ eventRun, runs: [gates, commits] }).action,
    );
    expect(actions.filter((a) => a === "review")).toHaveLength(1);
    expect(actions.filter((a) => a === "skip")).toHaveLength(1);
  });

  it("posts nothing when gates or commits failed on the head", () => {
    for (const failing of ["gates", "commits"]) {
      const gates = run({
        name: "gates",
        conclusion: failing === "gates" ? "failure" : "success",
      });
      const commits = run({
        name: "commits",
        conclusion: failing === "commits" ? "failure" : "success",
        updatedAt: "2026-12-06T10:05:00Z",
      });
      const eventRun = failing === "gates" ? commits : gates;
      expect(decide({ eventRun, runs: [gates, commits] }).action).toBe("skip");
    }
  });

  it("posts nothing when a check on the head was cancelled", () => {
    const gates = run({ name: "gates", conclusion: "cancelled" });
    const commits = run({ name: "commits", updatedAt: "2026-12-06T10:05:00Z" });
    expect(decide({ eventRun: commits, runs: [gates, commits] }).action).toBe(
      "skip",
    );
  });

  it("posts nothing for a commit that is no longer the head", () => {
    const gates = run({ name: "gates", headSha: OLD });
    const commits = run({ name: "commits", headSha: OLD });
    expect(decide({ eventRun: commits, runs: [gates, commits] }).action).toBe(
      "skip",
    );
  });

  it("posts no second review on a head the Revisor already reviewed", () => {
    const reviewed = [review({ commitId: HEAD, state: "COMMENTED" })];
    expect(decide({ reviews: reviewed }).action).toBe("skip");
    const gates = run({ name: "gates", updatedAt: "2026-12-06T10:00:00Z" });
    const commits = run({ name: "commits", updatedAt: "2026-12-06T10:01:00Z" });
    const rerun = { ...gates, updatedAt: "2026-12-06T11:00:00Z" };
    expect(
      decide({ eventRun: rerun, runs: [gates, commits], reviews: reviewed })
        .action,
    ).toBe("skip");
  });

  it("ignores a review on the head by another user", () => {
    const decision = decide({
      reviews: [review({ user: "cdpfernando", commitId: HEAD })],
    });
    expect(decision).toMatchObject({ action: "review", number: 1 });
  });

  it("waits while the implementador runs on the PR", () => {
    expect(decide({ implementadorActive: true }).action).toBe("wait");
  });

  it("posts nothing when the head moved during the wait", () => {
    const gates = run({ name: "gates", updatedAt: "2026-12-06T10:00:00Z" });
    const commits = run({ name: "commits", updatedAt: "2026-12-06T10:01:00Z" });
    expect(
      decide({
        eventRun: commits,
        runs: [gates, commits],
        implementadorActive: true,
      }).action,
    ).toBe("wait");
    const moved = pr({
      headSha: "f00d002",
      commits: [...pr().commits, { sha: "f00d002", author: "claude[bot]" }],
    });
    expect(
      decide({ pr: moved, eventRun: commits, runs: [gates, commits] }).action,
    ).toBe("skip");
  });

  it("applies revisao-humano with the exact comment after 70 minutes of waiting", () => {
    expect(WAIT_EXPIRED).toBe(
      "A revisão esperou 70 minutos sem que o Implementador terminasse neste PR. Precisa de revisão humana.",
    );
    expect(
      decide({ implementadorActive: true, waitedOut: true }),
    ).toMatchObject({ action: "revisao-humano", comment: WAIT_EXPIRED });
    expect(decide({ implementadorActive: false, waitedOut: true }).action).toBe(
      "review",
    );
  });

  it("posts nothing on a PR with 3 reviews in either mode", () => {
    const three = [
      review({ id: 1, state: "CHANGES_REQUESTED" }),
      review({ id: 2, state: "COMMENTED" }),
      review({ id: 3, state: "COMMENTED" }),
    ];
    expect(decide({ reviews: three }).action).toBe("skip");
    expect(
      decide({ pr: pr({ author: "cdpfernando" }), reviews: three }).action,
    ).toBe("skip");
    expect(decide({ reviews: three.slice(0, 2) })).toMatchObject({
      action: "review",
      number: 3,
    });
  });

  it("posts nothing on a claude PR labelled revisao-humano with only claude commits", () => {
    expect(decide({ pr: pr({ labels: ["revisao-humano"] }) }).action).toBe(
      "skip",
    );
  });

  it("posts nothing for a fork a base other than develop or another author", () => {
    expect(decide({ pr: pr({ headRepo: "terceiro/leafen" }) }).action).toBe(
      "skip",
    );
    expect(decide({ pr: pr({ headRepo: null }) }).action).toBe("skip");
    expect(decide({ pr: pr({ base: "master" }) }).action).toBe("skip");
    expect(decide({ pr: pr({ author: "terceiro" }) }).action).toBe("skip");
    expect(decide({ pr: pr({ author: "dependabot[bot]" }) }).action).toBe(
      "skip",
    );
  });

  it("posts nothing on a closed or merged PR", () => {
    expect(decide({ pr: pr({ state: "closed" }) }).action).toBe("skip");
    expect(decide({ pr: pr({ state: "closed", merged: true }) }).action).toBe(
      "skip",
    );
    expect(decide({ pr: null }).action).toBe("skip");
  });
});

describe("reviewMode", () => {
  it("reviews an owner PR as a comment", () => {
    expect(reviewMode(pr({ author: "cdpfernando" })).mode).toBe("comentário");
    expect(
      reviewMode(pr({ author: "cdpfernando", labels: ["revisao-humano"] }))
        .mode,
    ).toBe("comentário");
    expect(decide({ pr: pr({ author: "cdpfernando" }) })).toMatchObject({
      action: "review",
      mode: "comentário",
    });
  });

  it("reviews a claude PR with a human commit as a comment even with revisao-humano", () => {
    const human = [
      { sha: OLD, author: "cdpfernando" },
      { sha: HEAD, author: "claude[bot]" },
    ];
    expect(reviewMode(pr({ commits: human })).mode).toBe("comentário");
    expect(
      reviewMode(pr({ commits: human, labels: ["revisao-humano"] })).mode,
    ).toBe("comentário");
    const noUser = [{ sha: HEAD, author: null }];
    expect(reviewMode(pr({ commits: noUser })).mode).toBe("comentário");
    expect(reviewMode(pr()).mode).toBe("laço");
  });
});

describe("reviewCount", () => {
  it("counts reviews of github-actions[bot] in every state and no one else's", () => {
    const reviews = [
      review({ id: 1, state: "APPROVED" }),
      review({ id: 2, state: "CHANGES_REQUESTED" }),
      review({ id: 3, state: "COMMENTED" }),
      review({ id: 4, state: "DISMISSED" }),
      review({ id: 5, user: "cdpfernando", state: "APPROVED" }),
      review({ id: 6, user: "claude[bot]", state: "COMMENTED" }),
    ];
    expect(reviewCount(reviews)).toBe(4);
    expect(reviewCount([])).toBe(0);
  });
});

describe("choosePlan", () => {
  const PLAN = ".specs/features/f2-conta/plan.md";
  const reader =
    (files: Record<string, string>) => async (ref: string, path: string) =>
      files[`${ref}:${path}`] ?? null;

  it("reads the one cited plan from develop", async () => {
    const files = {
      [`develop:${PLAN}`]: "plano em develop",
      [`feature/issue-5:${PLAN}`]: "plano reescrito no PR",
    };
    expect(await choosePlan(`Plano: ${PLAN}`, reader(files))).toEqual({
      path: PLAN,
      content: "plano em develop",
    });
    expect(
      await choosePlan(`${PLAN} e de novo ${PLAN}`, reader(files)),
    ).toEqual({ path: PLAN, content: "plano em develop" });
  });

  it("returns no plan for a body with two plans", async () => {
    const files = {
      [`develop:${PLAN}`]: "a",
      "develop:.specs/features/f3-upload/plan.md": "b",
    };
    expect(
      await choosePlan(
        `${PLAN} e .specs/features/f3-upload/plan.md`,
        reader(files),
      ),
    ).toBeNull();
  });

  it("returns no plan for a body with no plan", async () => {
    expect(await choosePlan("Sem plano aqui.", reader({}))).toBeNull();
    expect(await choosePlan("", reader({}))).toBeNull();
  });

  it("returns no plan when the cited plan is missing on develop", async () => {
    const files = { [`feature/issue-5:${PLAN}`]: "só no PR" };
    expect(await choosePlan(PLAN, reader(files))).toBeNull();
  });
});

const promptInput = {
  pr: 7,
  sha: HEAD,
  number: 2,
  judge: "/tmp/revisor/the-judge/SKILL.md",
  agents: "/tmp/revisor/AGENTS.md",
  plan: {
    path: ".specs/features/f2-conta/plan.md",
    copy: "/tmp/revisor/plan.md",
  },
  findings: "/tmp/revisor/findings.json",
};

describe("reviewPrompt", () => {
  it("names the PR head the-judge AGENTS.md and the plan from develop", () => {
    const prompt = reviewPrompt(promptInput);
    expect(prompt).toContain("PR #7");
    expect(prompt).toContain(HEAD);
    expect(prompt).toContain("revisão 2");
    expect(prompt).toContain("/tmp/revisor/the-judge/SKILL.md");
    expect(prompt).toContain("/tmp/revisor/AGENTS.md");
    expect(prompt).toContain("/tmp/revisor/plan.md");
    expect(prompt).toContain(".specs/features/f2-conta/plan.md");
    expect(prompt).toContain("develop");
  });

  it("asks for Portuguese with literal verdict tokens", () => {
    const prompt = reviewPrompt(promptInput);
    expect(prompt).toContain("português do Brasil");
    expect(prompt).toContain("acentos");
    for (const token of ["APPROVE", "COMMENT", "REQUEST_CHANGES"]) {
      expect(prompt).toContain(`\`${token}\``);
    }
    expect(prompt).toMatch(/identificadores de código.*literais/s);
  });

  it("says to judge only against AGENTS.md when there is no plan", () => {
    const prompt = reviewPrompt({ ...promptInput, plan: null });
    expect(prompt).not.toContain("/tmp/revisor/plan.md");
    expect(prompt).toContain(
      "O corpo do PR não cita exatamente um .specs/features/<feature>/plan.md que exista em develop",
    );
    expect(prompt).toMatch(/só contra o .*AGENTS\.md.*diga isso no resumo/s);
  });

  it("tells the agent to write findings.json and post nothing", () => {
    const prompt = reviewPrompt(promptInput);
    expect(prompt).toContain("/tmp/revisor/findings.json");
    expect(prompt).toContain("Step 6");
    expect(prompt).toContain("post_review.py");
    for (const forbidden of [
      "não publique",
      "não comente",
      "não aplique labels",
      "não faça commit",
      "não dê push",
    ]) {
      expect(prompt.toLowerCase()).toContain(forbidden);
    }
  });
});

const findings = (over: Partial<Findings> = {}): Findings => ({
  verdict: "REQUEST_CHANGES",
  summary:
    "## TL;DR\nREQUEST_CHANGES: falta guarda.\n## Promote to lint rule\nnone",
  findings: [
    {
      path: "scripts/a.ts",
      line: 12,
      severity: "blocker",
      body: "🔴 divide por zero",
    },
    { path: "scripts/b.ts", line: 3, severity: "nit", body: "🟡 nome" },
    { path: "scripts/c.ts", severity: "pre-existing", body: "🟣 antigo" },
    { path: "scripts/d.ts", line: 8, severity: "pre-existing", body: "🟣 x" },
  ],
  ...over,
});

describe("reviewPayload", () => {
  const PLAN = ".specs/features/f2-conta/plan.md";

  it("pins the review to the head and anchors findings with a line", () => {
    const payload = reviewPayload({
      findings: findings(),
      mode: "laço",
      sha: HEAD,
      plan: PLAN,
    });
    expect(payload.commit_id).toBe(HEAD);
    expect(payload.body.startsWith(findings().summary)).toBe(true);
    expect(payload.comments).toEqual([
      {
        path: "scripts/a.ts",
        line: 12,
        side: "RIGHT",
        body: "🔴 divide por zero",
      },
      { path: "scripts/b.ts", line: 3, side: "RIGHT", body: "🟡 nome" },
    ]);
  });

  it("posts the verdict as the event in mode laço", () => {
    for (const verdict of ["APPROVE", "COMMENT", "REQUEST_CHANGES"] as const) {
      const payload = reviewPayload({
        findings: findings({ verdict }),
        mode: "laço",
        sha: HEAD,
        plan: PLAN,
      });
      expect(payload.event).toBe(verdict);
      expect(payload.body).not.toContain("Veredito da the-judge");
    }
  });

  it("posts COMMENT with the verdict token in the summary in mode comentário", () => {
    for (const verdict of ["APPROVE", "COMMENT", "REQUEST_CHANGES"] as const) {
      const payload = reviewPayload({
        findings: findings({ verdict }),
        mode: "comentário",
        sha: HEAD,
        plan: PLAN,
      });
      expect(payload.event).toBe("COMMENT");
      expect(payload.body).toContain(`Veredito da the-judge: **${verdict}**.`);
    }
  });

  it("ends the summary with the plan it was judged against", () => {
    const payload = reviewPayload({
      findings: findings(),
      mode: "laço",
      sha: HEAD,
      plan: PLAN,
    });
    expect(payload.body.trimEnd().split("\n").at(-1)).toBe(
      `Julgado contra o AGENTS.md e ${PLAN}, como estão em develop.`,
    );
  });

  it("ends the summary saying it was judged only against AGENTS.md", () => {
    const payload = reviewPayload({
      findings: findings(),
      mode: "comentário",
      sha: HEAD,
      plan: null,
    });
    expect(payload.body.trimEnd().split("\n").at(-1)).toBe(
      "Julgado só contra o AGENTS.md: o corpo do PR não cita exatamente um .specs/features/<feature>/plan.md que exista em develop.",
    );
  });
});

describe("foldComments", () => {
  it("folds the inline comments into the body keeping the event", () => {
    const payload = reviewPayload({
      findings: findings(),
      mode: "laço",
      sha: HEAD,
      plan: null,
    });
    const folded = foldComments(payload);
    expect(folded.comments).toEqual([]);
    expect(folded.event).toBe(payload.event);
    expect(folded.commit_id).toBe(HEAD);
    expect(folded.body.startsWith(payload.body)).toBe(true);
    expect(folded.body).toContain("`scripts/a.ts:12`: 🔴 divide por zero");
    expect(folded.body).toContain("`scripts/b.ts:3`: 🟡 nome");
  });
});

const VALID = JSON.stringify(findings());

const publish = (
  over: Partial<Parameters<typeof decidePublish>[0]> = {},
): ReturnType<typeof decidePublish> =>
  decidePublish({
    agentOutcome: "success",
    agentSeconds: 600,
    findingsText: VALID,
    gateExit: 0,
    pr: pr(),
    sha: HEAD,
    ...over,
  });

describe("decidePublish", () => {
  it("hands off with falhou when the agent failed", () => {
    expect(publish()).toMatchObject({ action: "post" });
    expect(publish({ agentOutcome: "failure" })).toEqual({
      action: "handoff",
      reason: "falhou",
    });
    expect(publish({ agentOutcome: "cancelled" })).toEqual({
      action: "handoff",
      reason: "falhou",
    });
    expect(publish({ agentOutcome: "" })).toEqual({
      action: "handoff",
      reason: "falhou",
    });
  });

  it("hands off with estourou 30 minutos when the agent ran out of time", () => {
    expect(publish({ agentOutcome: "failure", agentSeconds: 1800 })).toEqual({
      action: "handoff",
      reason: "estourou 30 minutos",
    });
    expect(publish({ agentOutcome: "failure", agentSeconds: 1815 })).toEqual({
      action: "handoff",
      reason: "estourou 30 minutos",
    });
    expect(publish({ agentOutcome: "failure", agentSeconds: 1799 })).toEqual({
      action: "handoff",
      reason: "falhou",
    });
    expect(publish({ agentOutcome: "cancelled", agentSeconds: 1900 })).toEqual({
      action: "handoff",
      reason: "estourou 30 minutos",
    });
    // Um agente que terminou em success no limite tem findings aprovados: publica.
    expect(publish({ agentSeconds: 1800 })).toMatchObject({ action: "post" });
    expect(publish({ agentSeconds: 1830 })).toMatchObject({ action: "post" });
  });

  it("hands off with falhou when findings are missing or invalid", () => {
    const bad = [
      null,
      "",
      "{não é json",
      JSON.stringify({ ...findings(), verdict: "LGTM" }),
      JSON.stringify({ verdict: "APPROVE", findings: [] }),
      JSON.stringify({ ...findings(), findings: "nada" }),
    ];
    for (const findingsText of bad) {
      expect(publish({ findingsText, gateExit: null })).toEqual({
        action: "handoff",
        reason: "falhou",
      });
    }
  });

  it("hands off with falhou when the-judge's gate refused the findings", () => {
    expect(publish({ gateExit: 1 })).toEqual({
      action: "handoff",
      reason: "falhou",
    });
    expect(publish({ gateExit: 2 })).toEqual({
      action: "handoff",
      reason: "falhou",
    });
    expect(publish({ gateExit: null })).toEqual({
      action: "handoff",
      reason: "falhou",
    });
  });

  it("posts nothing when the PR closed or the head moved during the review", () => {
    expect(publish({ pr: pr({ state: "closed" }) }).action).toBe("skip");
    expect(publish({ pr: pr({ headSha: "f00d002" }) }).action).toBe("skip");
    expect(publish({ pr: null }).action).toBe("skip");
    expect(
      publish({ pr: pr({ headSha: "f00d002" }), agentOutcome: "failure" })
        .action,
    ).toBe("skip");
  });
});

describe("handoffComment", () => {
  it("writes the exact handoff comment with the run link", () => {
    expect(
      handoffComment({ sha: HEAD, reason: "falhou", runUrl: RUN_URL }),
    ).toBe(
      `O Revisor falhou ao revisar ${HEAD}: falhou. Execução: ${RUN_URL}. Precisa de revisão humana.`,
    );
    expect(
      handoffComment({
        sha: HEAD,
        reason: "estourou 30 minutos",
        runUrl: RUN_URL,
      }),
    ).toBe(
      `O Revisor falhou ao revisar ${HEAD}: estourou 30 minutos. Execução: ${RUN_URL}. Precisa de revisão humana.`,
    );
  });
});

describe("afterReview", () => {
  it("dispatches a round for a COMMENT on review 1", () => {
    expect(
      afterReview({ mode: "laço", number: 1, verdict: "COMMENT" }),
    ).toEqual({ action: "dispatch" });
  });

  it("dispatches a round for a REQUEST_CHANGES on review 2", () => {
    expect(
      afterReview({ mode: "laço", number: 2, verdict: "REQUEST_CHANGES" }),
    ).toEqual({ action: "dispatch" });
  });

  it("closes the loop on review 3 without approval", () => {
    expect(LOOP_CLOSED).toBe(
      "Laço encerrado: 3ª revisão sem aprovação. Precisa de revisão humana.",
    );
    for (const verdict of ["COMMENT", "REQUEST_CHANGES"] as const) {
      expect(afterReview({ mode: "laço", number: 3, verdict })).toEqual({
        action: "revisao-humano",
        comment: LOOP_CLOSED,
      });
    }
  });

  it("does nothing after an APPROVE", () => {
    for (const number of [1, 2, 3]) {
      expect(afterReview({ mode: "laço", number, verdict: "APPROVE" })).toEqual(
        { action: "none" },
      );
    }
  });

  it("does nothing after a review in mode comentário", () => {
    for (const verdict of ["APPROVE", "COMMENT", "REQUEST_CHANGES"] as const) {
      for (const number of [1, 2, 3]) {
        expect(afterReview({ mode: "comentário", number, verdict })).toEqual({
          action: "none",
        });
      }
    }
  });
});

describe("dispatchRequest", () => {
  it("builds the dispatch of implementador with pr and review_id", () => {
    expect(dispatchRequest("cdpfernando/leafen", 7, 31415)).toEqual({
      path: "/repos/cdpfernando/leafen/actions/workflows/implementador.yml/dispatches",
      body: { ref: "develop", inputs: { pr: "7", review_id: "31415" } },
    });
  });

  it("accepts only 204", () => {
    expect(dispatchAccepted(204)).toBe(true);
    for (const status of [200, 201, 403, 404, 422, 500]) {
      expect(dispatchAccepted(status)).toBe(false);
    }
  });
});

describe("implementadorActive", () => {
  const target = { pr: 7, headRef: "feature/issue-5", issueTitle: "Conta" };

  it("finds a run for the issue the review round or the CI round of the PR", () => {
    for (const status of [
      "queued",
      "in_progress",
      "waiting",
      "pending",
      "requested",
    ]) {
      for (const title of [
        "Conta",
        reviewRoundTitle(7),
        ciRoundTitle("feature/issue-5"),
      ]) {
        expect(implementadorActive([{ status, title }], target)).toBe(true);
      }
    }
    expect(reviewRoundTitle(7)).toBe("rodada de revisão no PR #7");
    expect(ciRoundTitle("feature/issue-5")).toBe(
      "rodada de CI em feature/issue-5",
    );
  });

  it("ignores completed runs and runs of another PR", () => {
    expect(
      implementadorActive(
        [{ status: "completed", title: reviewRoundTitle(7) }],
        target,
      ),
    ).toBe(false);
    expect(
      implementadorActive(
        [
          { status: "in_progress", title: reviewRoundTitle(70) },
          { status: "in_progress", title: ciRoundTitle("feature/issue-50") },
          { status: "in_progress", title: "Outra issue" },
          { status: "in_progress", title: "implementador" },
        ],
        target,
      ),
    ).toBe(false);
    expect(
      implementadorActive([{ status: "in_progress", title: "Conta" }], {
        ...target,
        issueTitle: null,
      }),
    ).toBe(false);
  });
});

describe("waits", () => {
  it("re-reads every 30 seconds for at most 70 minutes", () => {
    expect(WAIT_MS).toBe(30_000);
    expect(WAIT_LIMIT_MS).toBe(70 * 60 * 1000);
  });
});

describe("logLine", () => {
  it("prints the action and its reason", () => {
    expect(logLine("skip", "PR #7 está fechado")).toBe(
      "revisor: skip - PR #7 está fechado",
    );
  });
});

describe("waitForDecision", () => {
  const MINUTE = 60_000;
  const setup = (opts: {
    activeFor: number;
    pr?: () => RevisorPr;
    reviewsAt?: (call: number) => ReviewRecord[];
  }) => {
    const gates = run({ name: "gates", updatedAt: "2026-12-06T10:00:00Z" });
    const commits = run({ name: "commits", updatedAt: "2026-12-06T10:01:00Z" });
    let clock = 0;
    let passes = 0;
    const calls = { pr: 0, implementador: 0, issue: 0, reviews: 0, runs: 0 };
    const sleeps: number[] = [];
    const readers: DecisionReaders = {
      eventRun: commits,
      readPr: async () => {
        calls.pr++;
        return (opts.pr ?? pr)();
      },
      readImplementadorRuns: async () => {
        calls.implementador++;
        passes++;
        return passes <= opts.activeFor
          ? [{ status: "in_progress", title: "rodada de revisão no PR #7" }]
          : [{ status: "completed", title: "rodada de revisão no PR #7" }];
      },
      readIssueTitle: async () => {
        calls.issue++;
        return "Conta";
      },
      readReviews: async () => {
        calls.reviews++;
        return opts.reviewsAt?.(calls.reviews) ?? [];
      },
      readRuns: async () => {
        calls.runs++;
        return [gates, commits];
      },
      sleep: async (ms) => {
        sleeps.push(ms);
        clock += ms;
      },
      now: () => clock,
      log: () => {},
    };
    return { readers, calls, sleeps, minutes: () => clock / MINUTE };
  };

  it("re-reads every 30 seconds and reviews once the implementador ends", async () => {
    const { readers, sleeps } = setup({ activeFor: 4 });
    const { decision } = await waitForDecision(readers);
    expect(sleeps).toEqual([30_000, 30_000, 30_000, 30_000]);
    expect(decision).toMatchObject({ action: "review", sha: HEAD, number: 1 });
  });

  it("reads only the implementador runs while it waits", async () => {
    const { readers, calls, sleeps } = setup({ activeFor: 50 });
    const { decision } = await waitForDecision(readers);
    expect(decision.action).toBe("review");
    expect(sleeps).toHaveLength(50);
    expect(calls.implementador).toBe(51);
    // The PR, the reviews and the CI runs: before the wait and once it ends, never during it.
    expect(calls.pr).toBe(3);
    expect(calls.reviews).toBe(2);
    expect(calls.runs).toBe(2);
    expect(calls.issue).toBe(1);
  });

  it("asks the API only for runs still queued pending or in progress", () => {
    expect([...QUERIED_STATUSES].sort()).toEqual([
      "in_progress",
      "pending",
      "queued",
    ]);
    for (const status of QUERIED_STATUSES) {
      expect(
        implementadorActive([{ status, title: reviewRoundTitle(7) }], {
          pr: 7,
          headRef: "feature/issue-5",
          issueTitle: null,
        }),
      ).toBe(true);
    }
  });

  it("reads reviews again before acting", async () => {
    const { readers } = setup({
      activeFor: 2,
      reviewsAt: (call) =>
        call === 1 ? [] : [review({ commitId: HEAD, state: "COMMENTED" })],
    });
    const { decision } = await waitForDecision(readers);
    expect(decision.action).toBe("skip");
  });

  it("applies revisao-humano when the implementador still runs after 70 minutes", async () => {
    const { readers, minutes } = setup({ activeFor: 10_000 });
    const { decision } = await waitForDecision(readers);
    expect(decision).toMatchObject({
      action: "revisao-humano",
      comment: WAIT_EXPIRED,
    });
    expect(minutes()).toBeGreaterThan(70);
    expect(minutes()).toBeLessThanOrEqual(70.5);
  });
});
