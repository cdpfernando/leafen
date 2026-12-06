import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

/** A GitHub Actions expression as it is written in a workflow. */
const expr = (inner: string) => `$${"{{"} ${inner} }}`;

const workflows = join(import.meta.dirname, "..", ".github", "workflows");
const read = (file: string) => readFileSync(join(workflows, file), "utf8");

type Step = {
  id?: string;
  name?: string;
  if?: string;
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
  "timeout-minutes"?: number;
};
type Job = {
  if?: string;
  needs?: string | string[];
  permissions?: Record<string, string>;
  outputs?: Record<string, string>;
  steps: Step[];
};

const text = read("revisor.yml");
const wf = parse(text);
const jobs: Record<string, Job> = wf.jobs ?? {};
const decisao = jobs.decisao;
const revisao = jobs.revisao;
const publicacao = jobs.publicacao;
const isAgent = (s: Step) =>
  s.uses?.startsWith("anthropics/claude-code-action") ?? false;
const isCheckout = (s: Step) => s.uses?.startsWith("actions/checkout") ?? false;
const allSteps = () => Object.values(jobs).flatMap((j) => j.steps);
const indexOf = (job: Job, predicate: (s: Step) => boolean) => {
  const i = job.steps.findIndex(predicate);
  expect(i).toBeGreaterThanOrEqual(0);
  return i;
};
const needs = (job: Job) =>
  typeof job.needs === "string" ? [job.needs] : (job.needs ?? []);
const agent = () => {
  const agents = revisao.steps.filter(isAgent);
  expect(agents).toHaveLength(1);
  return agents[0];
};

describe("revisor.yml", () => {
  it("triggers only on workflow_run of gates and commits completed", () => {
    expect(wf.name).toBe("revisor");
    expect(Object.keys(wf.on)).toEqual(["workflow_run"]);
    expect(Object.keys(wf.on.workflow_run).sort()).toEqual([
      "types",
      "workflows",
    ]);
    expect(wf.on.workflow_run.workflows).toEqual(["gates", "commits"]);
    expect(wf.on.workflow_run.types).toEqual(["completed"]);
    expect(Object.keys(jobs).sort()).toEqual([
      "decisao",
      "publicacao",
      "revisao",
    ]);
  });

  it("runs the decision only for successful pull_request runs of this repository", () => {
    expect(decisao.if).toBe(
      "github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'pull_request' && github.event.workflow_run.head_repository.full_name == github.repository",
    );
    expect(needs(decisao)).toEqual([]);
    expect(needs(revisao)).toEqual(["decisao"]);
    expect(needs(publicacao).sort()).toEqual(["decisao", "revisao"]);
    const checkouts = decisao.steps.filter(isCheckout);
    expect(checkouts).toHaveLength(1);
    expect(checkouts[0].with?.ref).toBe("develop");
    expect(checkouts[0].with?.["persist-credentials"]).toBe(false);
    expect(decisao.steps.some(isAgent)).toBe(false);
  });

  it("runs the agent and the publication only on a review decision", () => {
    expect(revisao.if).toBe("needs.decisao.outputs.action == 'review'");
    expect(publicacao.if).toBe(
      "always() && needs.decisao.outputs.action == 'review'",
    );
    expect(publicacao.steps.some(isAgent)).toBe(false);
    for (const step of publicacao.steps.filter(isCheckout)) {
      expect(step.with?.ref).toBe("develop");
    }
  });

  it("runs the agent with claude-opus-5-5 the oauth secret and 30 minutes", () => {
    const step = agent();
    expect(step.uses).toBe("anthropics/claude-code-action@v1");
    expect(step.with?.claude_code_oauth_token).toBe(
      expr("secrets.CLAUDE_CODE_OAUTH_TOKEN"),
    );
    expect(String(step.with?.claude_args)).toMatch(
      /(^|\s)--model claude-opus-5-5(\s|$)/,
    );
    expect(step["timeout-minutes"]).toBe(30);
    expect(step.with?.prompt).toBe(expr("steps.prepara.outputs.prompt"));
  });

  it("lets the agent read and write its files in the runner temp folder", () => {
    const args = String(agent().with?.claude_args).split(/ (?=--)/);
    expect(args).toContain(`--add-dir ${expr("runner.temp")}/revisor`);
  });

  it("references no anthropic api key", () => {
    expect(text).not.toContain("anthropic_api_key");
    expect(text).not.toContain("ANTHROPIC_API_KEY");
    expect(text.toLowerCase()).not.toContain("anthropic_api_key");
  });

  it("gives the agent a read-only GITHUB_TOKEN and no app identity", () => {
    expect(wf.permissions).toEqual({});
    expect(revisao.permissions).toEqual({
      contents: "read",
      "pull-requests": "read",
    });
    const step = agent();
    expect(step.with?.github_token).toBe(expr("github.token"));
    expect(step.with?.allowed_bots).toBe("claude[bot]");
    for (const job of Object.values(jobs)) {
      expect(Object.keys(job.permissions ?? {})).not.toContain("id-token");
    }
    expect(text).not.toContain("id-token");
  });

  it("writes to the PR only from the publication job", () => {
    expect(publicacao.permissions).toEqual({
      contents: "read",
      "pull-requests": "write",
      issues: "write",
      actions: "write",
    });
    // A decisão só escreve no PR o comentário e o label dos 70 minutos (C8).
    expect(decisao.permissions).toEqual({
      contents: "read",
      "pull-requests": "read",
      issues: "write",
      actions: "read",
    });
  });

  it("publishes in a job that always runs after the agent job", () => {
    const after = revisao.steps.find((s) =>
      /revisor\.ts" resultado/.test(s.run ?? ""),
    );
    expect(after?.if).toBe("always()");
    expect(after?.env?.AGENT_OUTCOME).toBe(expr("steps.agente.outcome"));
    expect(agent().id).toBe("agente");
    expect(revisao.outputs).toMatchObject({
      outcome: expr("steps.resultado.outputs.outcome"),
      seconds: expr("steps.resultado.outputs.seconds"),
      findings: expr("steps.resultado.outputs.findings"),
    });
    const publish = publicacao.steps.find((s) =>
      /revisor\.ts" publica/.test(s.run ?? ""),
    );
    expect(publish?.env).toMatchObject({
      AGENT_OUTCOME: expr(
        "needs.revisao.outputs.outcome || needs.revisao.result",
      ),
      AGENT_SECONDS: expr("needs.revisao.outputs.seconds"),
      FINDINGS: expr("needs.revisao.outputs.findings"),
      SHA: expr("needs.decisao.outputs.sha"),
      MODE: expr("needs.decisao.outputs.mode"),
    });
  });

  it("runs develop's scripts copied before any checkout of the PR", () => {
    expect(decisao.steps[0].with?.ref).toBe("develop");
    expect(decisao.steps[1].run).toBe(
      'cp scripts/revisor-lib.ts scripts/revisor.ts scripts/implementador-lib.ts "$RUNNER_TEMP/"',
    );
    for (const step of allSteps()) {
      if (/revisor\.ts|implementador\.ts/.test(step.run ?? "")) {
        if (step.run?.startsWith("cp ")) continue;
        expect(step.run).toMatch(/^node "\$RUNNER_TEMP\/revisor\.ts" [a-z-]+$/);
      }
    }
    const checkouts = revisao.steps
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => isCheckout(s));
    expect(checkouts).toHaveLength(2);
    expect(checkouts[0].s.with?.ref).toBe("develop");
    expect(checkouts[1].s.with?.ref).toBe(expr("needs.decisao.outputs.sha"));
    for (const { s } of checkouts) {
      expect(s.with?.["persist-credentials"]).toBe(false);
    }
    const copy = indexOf(revisao, (s) =>
      /cp -r \.claude\/skills\/the-judge AGENTS\.md "\$RUNNER_TEMP\/revisor\/"/.test(
        s.run ?? "",
      ),
    );
    const prepara = indexOf(revisao, (s) => s.id === "prepara");
    expect(copy).toBeLessThan(checkouts[1].i);
    expect(prepara).toBeLessThan(checkouts[1].i);
    expect(checkouts[1].i).toBeLessThan(indexOf(revisao, isAgent));
    expect(
      publicacao.steps.some((s) =>
        (s.run ?? "").includes(
          'cp .claude/skills/the-judge/scripts/review_gate.py "$RUNNER_TEMP/"',
        ),
      ),
    ).toBe(true);
  });

  it("queues runs per PR without cancelling", () => {
    expect(wf.concurrency).toEqual({
      group: `revisor-pr-${expr("github.event.workflow_run.pull_requests[0].number || github.event.workflow_run.head_branch")}`,
      "cancel-in-progress": false,
      queue: "max",
    });
  });

  it("interpolates nothing into a run script", () => {
    expect(allSteps().length).toBeGreaterThan(0);
    for (const step of allSteps()) {
      expect(step.run ?? "").not.toMatch(/\$\{\{/);
    }
  });
});

describe("implementador.yml", () => {
  it("passes the PR head before a review round to the step after it", () => {
    const implementador = parse(read("implementador.yml"));
    const after = implementador.jobs.rodada.steps.find((s: Step) =>
      /implementador\.ts" depois-da-rodada/.test(s.run ?? ""),
    );
    expect(after?.env?.HEAD_BEFORE).toBe(expr("steps.rodada.outputs.head"));
    expect(after?.env?.BRANCH).toBe(expr("steps.rodada.outputs.branch"));
    expect(after?.env?.SHA).toBeUndefined();
  });

  it("names each run after its issue review round or CI round", () => {
    const implementador = parse(read("implementador.yml"));
    expect(implementador["run-name"]).toBe(
      expr(
        "github.event_name == 'issues' && github.event.issue.title || github.event_name == 'workflow_dispatch' && format('rodada de revisão no PR #{0}', inputs.pr) || github.event.workflow_run.conclusion == 'failure' && format('rodada de CI em {0}', github.event.workflow_run.head_branch) || 'implementador'",
      ),
    );
  });
});
