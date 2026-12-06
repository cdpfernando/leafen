import { describe, expect, it } from "vitest";
import {
  afterIssueRun,
  afterRound,
  type CiRun,
  decideCiRound,
  decideEntry,
  decideReviewRound,
  EMPTY_REVIEW_ROUND,
  ENTRY_REFUSAL,
  type EntryInput,
  failureCount,
  isApproved,
  issuePrompt,
  LOOP_CLOSED,
  type PullRequest,
  planPaths,
  reviewRoundOutputs,
  roundMarker,
  roundPrompt,
  roundResult,
  roundsDone,
  runUrl,
  WAIT_EXPIRED,
} from "../scripts/implementador-lib.ts";

const PLAN = ".specs/features/f2-conta/plan.md";
const APPROVED = `# F2 Conta\n\n**Approved**: 2026-12-04 - user: "plan aprovado"\n\n## Problem\n`;
const RUN_URL = "https://github.com/cdpfernando/leafen/actions/runs/42";

describe("isApproved", () => {
  it("accepts a dated approval line with the user's words", () => {
    expect(isApproved('**Approved**: 2026-12-04 - user: "plan aprovado"')).toBe(
      true,
    );
  });

  it("refuses Approved pending", () => {
    expect(isApproved("**Approved**: pending")).toBe(false);
  });

  it("refuses the template approval line", () => {
    expect(
      isApproved(
        '**Approved**: <written when the user approves - YYYY-MM-DD - user: "their words">',
      ),
    ).toBe(false);
  });

  it("judges only the first Approved line", () => {
    const quoted = [
      "# F2",
      "",
      "**Approved**: pending",
      "",
      "```markdown",
      '**Approved**: 2026-12-04 - user: "x"',
      "```",
    ].join("\n");
    expect(isApproved(quoted)).toBe(false);
    const real = [
      "# F2",
      "",
      '**Approved**: 2026-12-04 - user: "ok"',
      "",
      "```markdown",
      "**Approved**: pending",
      "```",
    ].join("\n");
    expect(isApproved(real)).toBe(true);
  });

  it("finds the approval line among other lines with CRLF endings", () => {
    const plan =
      '# Plano\r\n\r\n**Approved**: 2026-12-04 - user: "plan aprovado"\r\n\r\n## Problem\r\n';
    expect(isApproved(plan)).toBe(true);
    expect(isApproved('x **Approved**: 2026-12-04 - user: "ok"')).toBe(false);
    expect(isApproved('**Approved**: 2026-12-04 - user: ""')).toBe(false);
    expect(isApproved('**Approved**: 2026-12-04 - user: "ok" e mais')).toBe(
      false,
    );
  });
});

describe("planPaths", () => {
  it("returns one path when the body cites it twice", () => {
    const body = `Implementar ${PLAN}.\n\nVer também \`${PLAN}\``;
    expect(planPaths(body)).toEqual([PLAN]);
  });

  it("returns two paths for f2-conta and f3-upload", () => {
    const body = `${PLAN} e .specs/features/f3-upload/plan.md`;
    expect(planPaths(body)).toEqual([
      PLAN,
      ".specs/features/f3-upload/plan.md",
    ]);
  });

  it("returns none for a body with no plan path", () => {
    expect(planPaths("Implementar a conta do fotógrafo.")).toEqual([]);
    expect(planPaths("")).toEqual([]);
    expect(planPaths(".specs/features/f2-conta/checks.md")).toEqual([]);
  });

  it("ignores paths whose folder breaks the pattern", () => {
    expect(planPaths(".specs/features/F2-Conta/plan.md")).toEqual([]);
    expect(planPaths(".specs/features/-f2/plan.md")).toEqual([]);
    expect(planPaths(".specs/features/f2_conta/plan.md")).toEqual([]);
    expect(planPaths(".specs/features/../plan.md")).toEqual([]);
    expect(planPaths(".specs/features/f2-conta/plan.mdx")).toEqual([]);
  });
});

function entry(overrides: Partial<EntryInput> = {}): EntryInput {
  return {
    issue: 20,
    body: `Implementar ${PLAN}`,
    labels: ["ia"],
    readPlan: async (ref, path) =>
      ref === "develop" && path === PLAN ? APPROVED : null,
    openPr: null,
    branchExists: false,
    ...overrides,
  };
}

describe("decideEntry", () => {
  it("runs on an approved plan read from develop", async () => {
    const reads: string[] = [];
    const decision = await decideEntry(
      entry({
        readPlan: async (ref, path) => {
          reads.push(`${ref}:${path}`);
          return ref === "develop" && path === PLAN ? APPROVED : null;
        },
      }),
    );
    expect(decision).toMatchObject({
      action: "run",
      plan: PLAN,
      branch: "feature/issue-20",
    });
    expect(reads).toEqual([`develop:${PLAN}`]);
  });

  it("refuses a plan approved only on a feature branch", async () => {
    const reads: string[] = [];
    const decision = await decideEntry(
      entry({
        readPlan: async (ref, path) => {
          reads.push(ref);
          return ref === "feature/f2-conta" && path === PLAN ? APPROVED : null;
        },
      }),
    );
    expect(decision).toMatchObject({
      action: "refuse",
      comment: ENTRY_REFUSAL,
    });
    expect(reads.every((ref) => ref === "develop")).toBe(true);
  });

  it("refuses with the exact comment when the body cites no path", async () => {
    const decision = await decideEntry(entry({ body: "Fazer a conta." }));
    expect(decision.action).toBe("refuse");
    expect(decision.comment).toBe(
      "Esta issue precisa citar exatamente um .specs/features/<feature>/plan.md que exista em develop com a linha **Approved**.",
    );
  });

  it("refuses with the exact comment when the body cites two paths", async () => {
    const decision = await decideEntry(
      entry({ body: `${PLAN} e .specs/features/f3-upload/plan.md` }),
    );
    expect(decision).toMatchObject({
      action: "refuse",
      comment: ENTRY_REFUSAL,
    });
  });

  it("refuses with the exact comment when the plan is missing on develop", async () => {
    const decision = await decideEntry(entry({ readPlan: async () => null }));
    expect(decision).toMatchObject({
      action: "refuse",
      comment: ENTRY_REFUSAL,
    });
  });

  it("refuses with the exact comment when the plan has no approval line", async () => {
    const decision = await decideEntry(
      entry({ readPlan: async () => "# F2\n\n**Approved**: pending\n" }),
    );
    expect(decision).toMatchObject({
      action: "refuse",
      comment: ENTRY_REFUSAL,
    });
  });

  it("comments the open PR link and runs no agent", async () => {
    const url = "https://github.com/cdpfernando/leafen/pull/31";
    const decision = await decideEntry(
      entry({ openPr: { url }, branchExists: true }),
    );
    expect(decision.action).toBe("pr-open");
    expect(decision.comment).toContain(url);
  });

  it("deletes a branch with no open PR before running", async () => {
    const decision = await decideEntry(entry({ branchExists: true }));
    expect(decision).toMatchObject({
      action: "run",
      branch: "feature/issue-20",
      deleteBranch: true,
    });
  });

  it("keeps nothing to delete when the branch does not exist", async () => {
    const decision = await decideEntry(entry({ branchExists: false }));
    expect(decision).toMatchObject({ action: "run", deleteBranch: false });
  });

  it("removes revisao-humano from the issue when it runs", async () => {
    const withLabel = await decideEntry(
      entry({ labels: ["ia", "revisao-humano"] }),
    );
    expect(withLabel).toMatchObject({ action: "run", removeLabel: true });
    const without = await decideEntry(entry({ labels: ["ia"] }));
    expect(without).toMatchObject({ action: "run", removeLabel: false });
    const refused = await decideEntry(
      entry({ body: "nada", labels: ["ia", "revisao-humano"] }),
    );
    expect(refused).not.toHaveProperty("removeLabel", true);
  });
});

describe("issuePrompt", () => {
  const prompt = issuePrompt({
    issue: 20,
    title: "Conta do fotógrafo",
    body: `Implementar ${PLAN}`,
    plan: PLAN,
  });

  it("names the plan the branch tlc-implement and the PR command with Closes", () => {
    expect(prompt).toContain(PLAN);
    expect(prompt).toContain("feature/issue-20");
    expect(prompt).toContain("tlc-implement");
    expect(prompt).toContain(
      "gh pr create --base develop --head feature/issue-20",
    );
    expect(prompt).toContain("Closes #20");
    expect(prompt).toContain("Conventional Commits");
  });

  it("tells the agent to ask by comment and apply revisao-humano", () => {
    expect(prompt).toContain("gh pr comment");
    expect(prompt).toContain("gh issue comment 20");
    expect(prompt).toContain("--add-label revisao-humano");
    expect(prompt).toMatch(/sem novo commit/);
    expect(prompt).toMatch(/label `ia`.*aval/);
  });

  it("carries the title and body and no issue comment", () => {
    expect(prompt).toContain("Conta do fotógrafo");
    expect(prompt).toContain(`Implementar ${PLAN}`);
    expect(prompt).toMatch(/Não leia os comentários da issue/);
  });
});

describe("afterIssueRun", () => {
  const pr = { url: "https://github.com/cdpfernando/leafen/pull/31" };

  it("comments the PR link when the agent opened the PR", () => {
    const out = afterIssueRun({
      agentOutcome: "success",
      openPr: pr,
      runUrl: RUN_URL,
    });
    expect(out.addLabel).toBe(false);
    expect(out.comment).toContain(pr.url);
  });

  it("labels and links the run when the agent failed", () => {
    const out = afterIssueRun({
      agentOutcome: "failure",
      openPr: null,
      runUrl: RUN_URL,
    });
    expect(out.addLabel).toBe(true);
    expect(out.comment).toContain(RUN_URL);
  });

  it("labels and links the run when the agent timed out", () => {
    for (const agentOutcome of ["failure", "cancelled"] as const) {
      const out = afterIssueRun({ agentOutcome, openPr: pr, runUrl: RUN_URL });
      expect(out.addLabel).toBe(true);
      expect(out.comment).toContain(RUN_URL);
    }
  });

  it("labels and links the run when no PR is open", () => {
    const out = afterIssueRun({
      agentOutcome: "success",
      openPr: null,
      runUrl: RUN_URL,
    });
    expect(out.addLabel).toBe(true);
    expect(out.comment).toContain(RUN_URL);
  });
});

let nextId = 1;
function run(
  name: "gates" | "commits",
  headSha: string,
  conclusion: string | null,
  minute: number,
  event = "pull_request",
): CiRun {
  return {
    id: nextId++,
    name,
    headSha,
    event,
    status: conclusion === null ? "in_progress" : "completed",
    conclusion,
    updatedAt: `2026-12-06T10:${String(minute).padStart(2, "0")}:00Z`,
  };
}

function pull(overrides: Partial<PullRequest> = {}): PullRequest {
  return {
    number: 31,
    state: "open",
    author: "claude[bot]",
    headRef: "feature/issue-20",
    headSha: "A",
    labels: [],
    commits: [{ sha: "A", author: "claude[bot]" }],
    createdAt: "2026-12-06T09:00:00Z",
    ...overrides,
  };
}

const shas = (...list: string[]) =>
  list.map((sha) => ({ sha, author: "claude[bot]" }));

describe("failureCount", () => {
  it("counts a commit with gates and commits failing as one", () => {
    const runs = [
      run("gates", "A", "failure", 1),
      run("commits", "A", "failure", 2),
    ];
    expect(failureCount(shas("A"), runs)).toBe(1);
  });

  it("counts A B and C red as three and D as four", () => {
    const runs = [
      run("gates", "A", "failure", 1),
      run("commits", "A", "success", 1),
      run("gates", "B", "success", 2),
      run("commits", "B", "failure", 2),
      run("gates", "C", "failure", 3),
      run("commits", "C", "failure", 3),
    ];
    expect(failureCount(shas("A", "B", "C"), runs)).toBe(3);
    const withD = [...runs, run("gates", "D", "failure", 4)];
    expect(failureCount(shas("A", "B", "C", "D"), withD)).toBe(4);
  });

  it("does not count a cancelled run", () => {
    const runs = [
      run("gates", "A", "cancelled", 1),
      run("commits", "A", "success", 1),
    ];
    expect(failureCount(shas("A"), runs)).toBe(0);
  });

  it("counts red heads a force-push removed from the PR", () => {
    const history = ["A", "B", "C"].map((sha, i) => ({
      ...run("gates", sha, "failure", 50 + i),
      prNumbers: [31],
    }));
    const elsewhere = { ...run("gates", "Y", "failure", 49), prNumbers: [7] };
    const d = { ...run("gates", "D", "failure", 54), prNumbers: [31] };
    const runs = [...history, elsewhere, d];
    expect(
      failureCount(shas("D"), runs, {
        number: 31,
        createdAt: "2026-12-06T09:00:00Z",
      }),
    ).toBe(4);
    const decision = decideCiRound({
      pr: pull({ headSha: "D", commits: shas("D") }),
      eventRun: d,
      runs: [
        ...runs,
        { ...run("commits", "D", "success", 53), prNumbers: [31] },
      ],
    });
    expect(decision).toMatchObject({
      action: "revisao-humano",
      comment: LOOP_CLOSED,
    });
  });

  it("ignores red runs of an earlier PR on the same branch", () => {
    const old = ["A", "B", "C"].map((sha, i) => ({
      ...run("gates", sha, "failure", 10 + i),
      createdAt: "2026-12-05T10:00:00Z",
      prNumbers: [31],
    }));
    const e = {
      ...run("gates", "E", "failure", 30),
      createdAt: "2026-12-06T10:30:00Z",
      prNumbers: [31],
    };
    const pr = { number: 31, createdAt: "2026-12-06T09:00:00Z" };
    expect(failureCount(shas("E"), [...old, e], pr)).toBe(1);
    const decision = decideCiRound({
      pr: pull({ headSha: "E", commits: shas("E") }),
      eventRun: e,
      runs: [...old, e, run("commits", "E", "success", 29)],
    });
    expect(decision.action).toBe("round");
  });

  it("counts only runs triggered by pull_request", () => {
    const runs = [run("gates", "A", "failure", 1, "push")];
    expect(failureCount(shas("A"), runs)).toBe(0);
    const foreign = [run("gates", "Z", "failure", 1)];
    expect(failureCount(shas("A"), foreign)).toBe(0);
  });
});

describe("decideCiRound", () => {
  it("runs one round for A when both checks failed", () => {
    const gates = run("gates", "A", "failure", 5);
    const commits = run("commits", "A", "failure", 2);
    const runs = [gates, commits];
    const decisions = [gates, commits].map((eventRun) =>
      decideCiRound({ pr: pull(), eventRun, runs }),
    );
    expect(decisions.filter((d) => d.action === "round")).toHaveLength(1);
    expect(decisions.filter((d) => d.action === "skip")).toHaveLength(1);
    const round = decisions.find((d) => d.action === "round");
    expect(round).toMatchObject({ sha: "A" });
    expect(
      round && "failed" in round ? round.failed.map((r) => r.name).sort() : [],
    ).toEqual(["commits", "gates"]);
  });

  it("waits while the other check on the head still runs", () => {
    const gates = run("gates", "A", "failure", 3);
    const commits = run("commits", "A", null, 1);
    expect(
      decideCiRound({ pr: pull(), eventRun: gates, runs: [gates, commits] })
        .action,
    ).toBe("wait");
    expect(
      decideCiRound({ pr: pull(), eventRun: gates, runs: [gates] }).action,
    ).toBe("wait");
  });

  it("runs a round when commits failed and gates passed later", () => {
    const commits = run("commits", "A", "failure", 1);
    const gatesRunning = run("gates", "A", null, 1);
    expect(
      decideCiRound({
        pr: pull(),
        eventRun: commits,
        runs: [commits, gatesRunning],
      }).action,
    ).toBe("wait");
    const gatesDone = {
      ...gatesRunning,
      status: "completed",
      conclusion: "success",
      updatedAt: "2026-12-06T10:09:00Z",
    };
    const decision = decideCiRound({
      pr: pull(),
      eventRun: commits,
      runs: [commits, gatesDone],
    });
    expect(decision).toMatchObject({ action: "round", sha: "A" });
  });

  it("runs one round for each of A B and C", () => {
    const history: CiRun[] = [];
    let rounds = 0;
    for (const [i, sha] of ["A", "B", "C"].entries()) {
      const gates = run("gates", sha, "failure", 10 + i * 2);
      const commits = run("commits", sha, "success", 10 + i * 2 - 1);
      history.push(gates, commits);
      const pr = pull({
        headSha: sha,
        commits: shas(...["A", "B", "C"].slice(0, i + 1)),
      });
      const decision = decideCiRound({ pr, eventRun: gates, runs: history });
      if (decision.action === "round") rounds++;
    }
    expect(rounds).toBe(3);
  });

  it("applies revisao-humano with the exact comment on the fourth failure", () => {
    const history = ["A", "B", "C", "D"].flatMap((sha, i) => [
      run("gates", sha, "failure", 20 + i),
      run("commits", sha, "success", 20 + i),
    ]);
    const eventRun = history[6];
    const decision = decideCiRound({
      pr: pull({ headSha: "D", commits: shas("A", "B", "C", "D") }),
      eventRun,
      runs: history,
    });
    expect(decision.action).toBe("revisao-humano");
    expect(decision).toMatchObject({
      comment: "Laço encerrado: 4ª falha de CI. Precisa de revisão humana.",
    });
    expect(LOOP_CLOSED).toBe(
      "Laço encerrado: 4ª falha de CI. Precisa de revisão humana.",
    );
  });

  it("runs no second round for a commit whose round already ran", () => {
    const gates = run("gates", "A", "failure", 60);
    const runs = [gates, run("commits", "A", "success", 59)];
    expect(decideCiRound({ pr: pull(), eventRun: gates, runs }).action).toBe(
      "round",
    );
    const rerun = { ...gates, updatedAt: "2026-12-06T11:20:00Z" };
    expect(
      decideCiRound({
        pr: pull(),
        eventRun: rerun,
        runs: [rerun, runs[1]],
        roundsDone: ["A"],
      }).action,
    ).toBe("skip");
    const reopened = [
      run("gates", "A", "failure", 70),
      run("commits", "A", "failure", 71),
    ];
    expect(
      decideCiRound({
        pr: pull(),
        eventRun: reopened[1],
        runs: [...runs, ...reopened],
        roundsDone: ["A"],
      }).action,
    ).toBe("skip");
  });

  it("carries the marker of the commit on a round", () => {
    const gates = run("gates", "A", "failure", 66);
    const decision = decideCiRound({
      pr: pull(),
      eventRun: gates,
      runs: [gates, run("commits", "A", "success", 65)],
    });
    expect(decision).toMatchObject({
      action: "round",
      marker: "Rodada de CI em A.",
    });
    expect(
      roundsDone([{ user: "github-actions[bot]", body: roundMarker("A") }]),
    ).toEqual(["A"]);
  });

  it("waits while the issue agent still runs on the PR branch", () => {
    const gates = run("gates", "A", "failure", 62);
    const runs = [gates, run("commits", "A", "success", 61)];
    expect(
      decideCiRound({ pr: pull(), eventRun: gates, runs, issueRunActive: true })
        .action,
    ).toBe("wait");
  });

  it("applies revisao-humano when the wait runs out", () => {
    const gates = run("gates", "A", "failure", 64);
    const running = run("commits", "A", null, 63);
    for (const input of [
      { runs: [gates, running], issueRunActive: false },
      {
        runs: [gates, run("commits", "A", "success", 63)],
        issueRunActive: true,
      },
    ]) {
      const decision = decideCiRound({
        pr: pull(),
        eventRun: gates,
        waitedOut: true,
        ...input,
      });
      expect(decision).toMatchObject({
        action: "revisao-humano",
        comment: WAIT_EXPIRED,
      });
    }
    expect(WAIT_EXPIRED).toMatch(/revisão humana/);
  });

  it("runs no round for A once the head moved to B", () => {
    const gates = run("gates", "A", "failure", 30);
    const commits = run("commits", "A", "failure", 29);
    const decision = decideCiRound({
      pr: pull({ headSha: "B", commits: shas("A", "B") }),
      eventRun: gates,
      runs: [gates, commits],
    });
    expect(decision.action).toBe("skip");
  });

  const redA = () => {
    const gates = run("gates", "A", "failure", 40);
    return { gates, runs: [gates, run("commits", "A", "success", 39)] };
  };

  it("runs no round after a commit by another author", () => {
    const { gates, runs } = redA();
    const decision = decideCiRound({
      pr: pull({
        commits: [
          { sha: "Z", author: "claude[bot]" },
          { sha: "A", author: "cdpfernando" },
        ],
      }),
      eventRun: gates,
      runs,
    });
    expect(decision.action).toBe("skip");
  });

  it("runs no round when the owner committed before a failing claude commit", () => {
    const { gates, runs } = redA();
    const decision = decideCiRound({
      pr: pull({
        commits: [
          { sha: "Y", author: "claude[bot]" },
          { sha: "Z", author: "cdpfernando" },
          { sha: "A", author: "claude[bot]" },
        ],
      }),
      eventRun: gates,
      runs,
    });
    expect(decision.action).toBe("skip");
  });

  it("runs no round for a commit GitHub attributes to github-actions[bot]", () => {
    const { gates, runs } = redA();
    for (const author of ["github-actions[bot]", null]) {
      const decision = decideCiRound({
        pr: pull({ commits: [{ sha: "A", author }] }),
        eventRun: gates,
        runs,
      });
      expect(decision.action).toBe("skip");
    }
  });

  it("runs no round on a PR labelled revisao-humano", () => {
    const { gates, runs } = redA();
    const decision = decideCiRound({
      pr: pull({ labels: ["revisao-humano"] }),
      eventRun: gates,
      runs,
    });
    expect(decision.action).toBe("skip");
  });

  it("runs no round on a closed PR", () => {
    const { gates, runs } = redA();
    const decision = decideCiRound({
      pr: pull({ state: "closed" }),
      eventRun: gates,
      runs,
    });
    expect(decision.action).toBe("skip");
  });

  it("runs no round and posts nothing on a PR not by claude[bot]", () => {
    const { gates, runs } = redA();
    const decision = decideCiRound({
      pr: pull({
        author: "cdpfernando",
        commits: [{ sha: "A", author: "cdpfernando" }],
      }),
      eventRun: gates,
      runs,
    });
    expect(decision.action).toBe("skip");
    expect(decision).not.toHaveProperty("comment");
  });
});

describe("roundsDone", () => {
  it("reads round markers only from github-actions[bot] comments", () => {
    const done = roundsDone([
      { user: "github-actions[bot]", body: "Rodada de CI em abc123." },
      { user: "cdpfernando", body: "Rodada de CI em def456." },
      { user: "github-actions[bot]", body: "PR aberto por claude[bot]" },
      { user: "github-actions[bot]", body: "Rodada de CI em fff999." },
    ]);
    expect(done).toEqual(["abc123", "fff999"]);
  });
});

describe("runUrl", () => {
  it("builds the link of the workflow run", () => {
    expect(runUrl("https://github.com", "cdpfernando/leafen", "42")).toBe(
      "https://github.com/cdpfernando/leafen/actions/runs/42",
    );
  });
});

describe("decideReviewRound", () => {
  const review = {
    id: 777,
    pr: 31,
    user: "github-actions[bot]",
    body: "Faltou validar o tamanho.",
  };
  const inputs = { pr: "31", review_id: "777" };

  it("runs a round for a review of the PR by github-actions[bot]", () => {
    const decision = decideReviewRound({ inputs, pr: pull(), review });
    expect(decision).toMatchObject({ action: "round" });
  });

  it("applies the guards of criteria 19 20 and 21", () => {
    const cases: PullRequest[] = [
      pull({
        commits: [
          { sha: "Z", author: "cdpfernando" },
          { sha: "A", author: "claude[bot]" },
        ],
      }),
      pull({ labels: ["revisao-humano"] }),
      pull({ author: "cdpfernando" }),
      pull({ state: "closed" }),
    ];
    for (const pr of cases) {
      expect(decideReviewRound({ inputs, pr, review }).action).not.toBe(
        "round",
      );
    }
  });

  it("refuses a review that does not belong to the PR naming review_id", () => {
    const decision = decideReviewRound({ inputs, pr: pull(), review: null });
    expect(decision.action).toBe("refuse");
    expect(decision.reason).toBe("review_id 777 não pertence ao PR #31");
    const other = decideReviewRound({
      inputs,
      pr: pull(),
      review: { ...review, pr: 32 },
    });
    expect(other.action).toBe("refuse");
    expect(other.reason).toContain("review_id");
  });

  it("refuses a review by another user naming review_id", () => {
    const decision = decideReviewRound({
      inputs,
      pr: pull(),
      review: { ...review, user: "cdpfernando" },
    });
    expect(decision.action).toBe("refuse");
    expect(decision.reason).toContain("review_id 777");
    expect(decision.reason).toContain("cdpfernando");
  });

  it("refuses a non-numeric input naming it", () => {
    const badPr = decideReviewRound({
      inputs: { pr: "31a", review_id: "777" },
      pr: null,
      review: null,
    });
    expect(badPr.action).toBe("refuse");
    expect(badPr.reason).toMatch(/^pr /);
    const badReview = decideReviewRound({
      inputs: { pr: "31", review_id: " 777" },
      pr: null,
      review: null,
    });
    expect(badReview.action).toBe("refuse");
    expect(badReview.reason).toMatch(/^review_id /);
    const noPr = decideReviewRound({ inputs, pr: null, review: null });
    expect(noPr.action).toBe("refuse");
    expect(noPr.reason).toMatch(/^pr /);
  });
});

describe("roundPrompt", () => {
  it("points the agent at the failed logs on the PR branch", () => {
    const prompt = roundPrompt({
      kind: "ci",
      pr: 31,
      branch: "feature/issue-20",
      logs: ["/tmp/logs/gates.log", "/tmp/logs/commits.log"],
    });
    expect(prompt).toContain("#31");
    expect(prompt).toContain("feature/issue-20");
    expect(prompt).toContain("/tmp/logs/gates.log");
    expect(prompt).toContain("/tmp/logs/commits.log");
    expect(prompt).toContain("git push origin feature/issue-20");
    expect(prompt).toContain("--add-label revisao-humano");
    expect(prompt).toMatch(/Não abra outro PR/);
  });

  it("tells the round agent not to rewrite the branch", () => {
    for (const prompt of [
      roundPrompt({ kind: "ci", pr: 31, branch: "feature/issue-20", logs: [] }),
      roundPrompt({
        kind: "review",
        pr: 31,
        branch: "feature/issue-20",
        review: { id: 1, body: "x", comments: [] },
      }),
    ]) {
      expect(prompt).toMatch(/Não use force-push nem rebase/);
      expect(prompt).not.toMatch(/--force/);
    }
  });

  it("carries the review body and every inline comment", () => {
    const prompt = roundPrompt({
      kind: "review",
      pr: 31,
      branch: "feature/issue-20",
      review: {
        id: 777,
        body: "Faltou validar o tamanho.",
        comments: [
          { path: "app/api/saude/route.ts", line: 4, body: "Use no-store." },
          { path: "tests/saude.test.ts", line: null, body: "Falta o 405." },
        ],
      },
    });
    expect(prompt).toContain("Faltou validar o tamanho.");
    expect(prompt).toContain("app/api/saude/route.ts:4");
    expect(prompt).toContain("Use no-store.");
    expect(prompt).toContain("tests/saude.test.ts");
    expect(prompt).toContain("Falta o 405.");
    expect(prompt).toContain("git push origin feature/issue-20");
  });
});

describe("afterRound", () => {
  it("labels the PR when a review round ends with no new commit", () => {
    expect(EMPTY_REVIEW_ROUND).toBe(
      "A rodada de revisão terminou sem commit novo. Precisa de revisão humana.",
    );
    expect(
      afterRound({
        agentOutcome: "success",
        runUrl: RUN_URL,
        review: { headBefore: "abc1234", headAfter: "abc1234" },
      }),
    ).toEqual({ addLabel: true, comment: EMPTY_REVIEW_ROUND });
  });

  it("reads the head after the agent from the branch ref", async () => {
    const asked: string[] = [];
    const readBranchHead = async (branch: string) => {
      asked.push(branch);
      return "def5678";
    };
    expect(
      await roundResult({
        agentOutcome: "success",
        runUrl: RUN_URL,
        headBefore: "abc1234",
        branch: "feature/issue-5",
        readBranchHead,
      }),
    ).toBeNull();
    expect(asked).toEqual(["feature/issue-5"]);
    expect(
      await roundResult({
        agentOutcome: "success",
        runUrl: RUN_URL,
        headBefore: "abc1234",
        branch: "feature/issue-5",
        readBranchHead: async () => "abc1234",
      }),
    ).toEqual({ addLabel: true, comment: EMPTY_REVIEW_ROUND });
  });

  it("reads no branch head on a CI round", async () => {
    let read = false;
    expect(
      await roundResult({
        agentOutcome: "success",
        runUrl: RUN_URL,
        headBefore: "",
        branch: "feature/issue-5",
        readBranchHead: async () => {
          read = true;
          return null;
        },
      }),
    ).toBeNull();
    expect(read).toBe(false);
  });

  it("passes the PR head read before the agent as head", () => {
    const pr = {
      number: 7,
      state: "open" as const,
      author: "claude[bot]",
      headRef: "feature/issue-5",
      headSha: "abc1234",
      labels: [],
      commits: [],
      createdAt: "2026-12-06T10:00:00Z",
    };
    expect(reviewRoundOutputs({ pr, prompt: "p" })).toEqual({
      action: "round",
      pr: "7",
      branch: "feature/issue-5",
      head: "abc1234",
      prompt: "p",
    });
  });

  it("does nothing when a review round pushed a commit", () => {
    expect(
      afterRound({
        agentOutcome: "success",
        runUrl: RUN_URL,
        review: { headBefore: "abc1234", headAfter: "def5678" },
      }),
    ).toBeNull();
  });

  it("labels the PR and links the run when the agent failed or timed out", () => {
    for (const agentOutcome of ["failure", "cancelled"] as const) {
      const out = afterRound({ agentOutcome, runUrl: RUN_URL });
      expect(out).not.toBeNull();
      expect(out?.addLabel).toBe(true);
      expect(out?.comment).toContain(RUN_URL);
    }
  });

  it("does nothing when the agent succeeded", () => {
    expect(afterRound({ agentOutcome: "success", runUrl: RUN_URL })).toBeNull();
  });
});
