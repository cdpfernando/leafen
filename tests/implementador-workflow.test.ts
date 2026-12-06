import { readdirSync, readFileSync } from "node:fs";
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
  concurrency?: { group: string; "cancel-in-progress": boolean };
  permissions?: Record<string, string>;
  steps: Step[];
};

const wf = parse(read("implementador.yml"));
const jobs: Record<string, Job> = wf.jobs;
const issueJob = jobs.issue;
const roundJob = jobs.rodada;
const agentOf = (job: Job) => {
  const agents = job.steps.filter((s) =>
    s.uses?.startsWith("anthropics/claude-code-action"),
  );
  expect(agents).toHaveLength(1);
  return agents[0];
};
const indexOf = (job: Job, predicate: (s: Step) => boolean) => {
  const i = job.steps.findIndex(predicate);
  expect(i).toBeGreaterThanOrEqual(0);
  return i;
};
const allSteps = () => Object.values(jobs).flatMap((j) => j.steps);

describe("implementador.yml", () => {
  it("triggers on issues labeled workflow_run of gates and commits and workflow_dispatch only", () => {
    expect(wf.name).toBe("implementador");
    expect(Object.keys(wf.on).sort()).toEqual([
      "issues",
      "workflow_dispatch",
      "workflow_run",
    ]);
    expect(wf.on.issues).toEqual({ types: ["labeled"] });
    expect(wf.on.workflow_run.workflows).toEqual(["gates", "commits"]);
    expect(wf.on.workflow_run.types).toEqual(["completed"]);
    expect(Object.keys(wf.on.workflow_run).sort()).toEqual([
      "types",
      "workflows",
    ]);
    expect(Object.keys(jobs).sort()).toEqual(["issue", "rodada"]);
  });

  it("starts the issue job only for ia applied by cdpfernando", () => {
    const cond = issueJob.if ?? "";
    expect(cond).toContain("github.event_name == 'issues'");
    expect(cond).toContain("github.event.label.name == 'ia'");
    expect(cond).toContain("github.event.sender.login == 'cdpfernando'");
    expect(cond).not.toMatch(/\|\|/);
    expect(roundJob.if ?? "").not.toContain("'issues'");
    expect(roundJob.if ?? "").toMatch(/github\.event_name == 'workflow_run'/);
  });

  it("declares workflow_dispatch inputs pr and review_id as required strings", () => {
    const inputs = wf.on.workflow_dispatch.inputs;
    expect(Object.keys(inputs).sort()).toEqual(["pr", "review_id"]);
    for (const name of ["pr", "review_id"]) {
      expect(inputs[name].required).toBe(true);
      expect(inputs[name].type).toBe("string");
    }
  });

  it("runs workflow_run rounds only on failure of pull_request runs", () => {
    const cond = (roundJob.if ?? "").replace(/\s+/g, " ");
    expect(cond).toContain(
      "github.event_name == 'workflow_run' && github.event.workflow_run.conclusion == 'failure' && github.event.workflow_run.event == 'pull_request'",
    );
    expect(cond).toContain("github.event_name == 'workflow_dispatch'");
  });

  it("queues issue runs per issue without cancelling", () => {
    expect(issueJob.concurrency).toEqual({
      group: "implementador-issue-" + expr("github.event.issue.number"),
      "cancel-in-progress": false,
    });
    expect(wf.concurrency).toBeUndefined();
  });

  it("queues rounds per PR without cancelling", () => {
    expect(roundJob.concurrency).toEqual({
      group:
        "implementador-pr-" +
        expr(
          "inputs.pr || github.event.workflow_run.pull_requests[0].number || github.event.workflow_run.head_branch",
        ),
      "cancel-in-progress": false,
      queue: "max",
    });
    const decide = indexOf(roundJob, (s) => s.id === "rodada");
    expect(decide).toBeLessThan(
      indexOf(roundJob, (s) => s.uses?.startsWith("anthropics/") ?? false),
    );
  });

  it("runs the agent with claude-opus-5-5 the oauth secret and the claude[bot] identity", () => {
    for (const job of [issueJob, roundJob]) {
      const agent = agentOf(job);
      expect(agent.uses).toBe("anthropics/claude-code-action@v1");
      const w = agent.with ?? {};
      expect(String(w.claude_args)).toMatch(/--model claude-opus-5-5(\s|$)/);
      expect(w.claude_code_oauth_token).toBe(
        expr("secrets.CLAUDE_CODE_OAUTH_TOKEN"),
      );
      expect(w.bot_id).toBe("209825114");
      expect(w.bot_name).toBe("claude[bot]");
      expect(w).not.toHaveProperty("github_token");
      expect(w).not.toHaveProperty("anthropic_api_key");
      expect(job.permissions?.["id-token"]).toBe("write");
    }
  });

  it("marks the round on the PR right before the round agent", () => {
    const mark = indexOf(roundJob, (s) =>
      /implementador\.ts" marca-rodada$/m.test(s.run ?? ""),
    );
    const agent = indexOf(
      roundJob,
      (s) => s.uses?.startsWith("anthropics/") ?? false,
    );
    expect(mark).toBe(agent - 1);
    const step = roundJob.steps[mark];
    expect(step.if).toBe("steps.rodada.outputs.action == 'round'");
    expect(step.env?.PR).toBe(expr("steps.rodada.outputs.pr"));
    expect(step.env?.SHA).toBe(expr("steps.rodada.outputs.sha"));
    const decide = indexOf(roundJob, (s) => s.id === "rodada");
    expect(decide).toBeLessThan(mark);
  });

  it("lets only the round agent act on runs started by claude[bot]", () => {
    expect(agentOf(roundJob).with?.allowed_bots).toBe("claude[bot]");
    expect(agentOf(issueJob).with).not.toHaveProperty("allowed_bots");
  });

  it("limits the issue agent to 60 minutes and the round agent to 30", () => {
    expect(agentOf(issueJob)["timeout-minutes"]).toBe(60);
    expect(agentOf(roundJob)["timeout-minutes"]).toBe(30);
  });

  it("checks out develop for the issue and the PR branch for a round without persisted credentials", () => {
    const checkouts = allSteps().filter((s) =>
      s.uses?.startsWith("actions/checkout"),
    );
    expect(checkouts.length).toBeGreaterThanOrEqual(3);
    for (const step of checkouts) {
      expect(step.with?.["persist-credentials"]).toBe(false);
    }
    const issueCheckouts = issueJob.steps.filter((s) =>
      s.uses?.startsWith("actions/checkout"),
    );
    expect(issueCheckouts).toHaveLength(1);
    expect(issueCheckouts[0].with?.ref).toBe("develop");
    const roundCheckouts = roundJob.steps.filter((s) =>
      s.uses?.startsWith("actions/checkout"),
    );
    expect(roundCheckouts).toHaveLength(2);
    expect(roundCheckouts[0].with?.ref).toBe("develop");
    expect(roundCheckouts[1].with?.ref).toBe(
      expr("steps.rodada.outputs.branch"),
    );
  });

  it("creates feature/issue-N from develop after deleting the old branch and before the agent", () => {
    const decide = indexOf(issueJob, (s) => s.id === "entrada");
    const create = indexOf(issueJob, (s) =>
      /git switch -c "\$BRANCH"/.test(s.run ?? ""),
    );
    const agent = indexOf(
      issueJob,
      (s) => s.uses?.startsWith("anthropics/") ?? false,
    );
    expect(decide).toBeLessThan(create);
    expect(create).toBeLessThan(agent);
    expect(issueJob.steps[create].env?.BRANCH).toBe(
      expr("steps.entrada.outputs.branch"),
    );
    expect(issueJob.steps[decide].run).toMatch(/implementador\.ts" entrada$/m);
  });

  it("runs the issue agent only when the entry decision is run", () => {
    const agent = agentOf(issueJob);
    expect(agent.if).toBe("steps.entrada.outputs.action == 'run'");
    const roundAgent = agentOf(roundJob);
    expect(roundAgent.if).toBe("steps.rodada.outputs.action == 'round'");
  });

  it("decides with develop's script before checking out the PR branch", () => {
    for (const job of [issueJob, roundJob]) {
      const copy = indexOf(job, (s) =>
        /cp scripts\/implementador-lib\.ts scripts\/implementador\.ts "\$RUNNER_TEMP\/"/.test(
          s.run ?? "",
        ),
      );
      expect(copy).toBe(1);
      for (const step of job.steps) {
        if (
          step.run?.includes("implementador.ts") &&
          step !== job.steps[copy]
        ) {
          expect(step.run).toMatch(/node "\$RUNNER_TEMP\/implementador\.ts" /);
        }
      }
    }
    const decide = indexOf(roundJob, (s) => s.id === "rodada");
    const prCheckout = roundJob.steps.findIndex(
      (s, i) => i > 0 && s.uses?.startsWith("actions/checkout"),
    );
    expect(decide).toBeLessThan(prCheckout);
  });

  it("handles the agent result in a step that always runs", () => {
    const after = issueJob.steps.find((s) =>
      /implementador\.ts" depois-da-issue/.test(s.run ?? ""),
    );
    expect(after?.if).toBe("always() && steps.entrada.outputs.action == 'run'");
    expect(after?.env?.AGENT_OUTCOME).toBe(expr("steps.agente.outcome"));
    expect(agentOf(issueJob).id).toBe("agente");
    const afterRoundStep = roundJob.steps.find((s) =>
      /implementador\.ts" depois-da-rodada/.test(s.run ?? ""),
    );
    expect(afterRoundStep?.if).toBe(
      "always() && steps.rodada.outputs.action == 'round'",
    );
    expect(afterRoundStep?.env?.AGENT_OUTCOME).toBe(
      expr("steps.agente.outcome"),
    );
    expect(agentOf(roundJob).id).toBe("agente");
  });

  it("opens no PR from a workflow step", () => {
    for (const step of allSteps()) {
      expect(step.run ?? "").not.toMatch(/gh pr create/);
    }
    const cli = readFileSync(
      join(import.meta.dirname, "..", "scripts", "implementador.ts"),
      "utf8",
    );
    expect(cli).not.toMatch(/["'`]POST["'`][^\n]*\/pulls["'`]/);
    expect(cli).not.toMatch(/\/pulls["'`],\s*\{\s*method:\s*["'`]POST/);
  });

  it("interpolates no event text or input into a run script", () => {
    for (const step of allSteps()) {
      expect(step.run ?? "").not.toMatch(/\$\{\{/);
    }
  });
});

describe("workflows", () => {
  it("no workflow references anthropic_api_key", () => {
    const files = readdirSync(workflows);
    expect(files).toContain("implementador.yml");
    for (const file of files) {
      expect(read(file).toLowerCase()).not.toContain("anthropic_api_key");
    }
  });

  it("gates.yml is named gates and commits.yml is named commits", () => {
    expect(parse(read("gates.yml")).name).toBe("gates");
    expect(parse(read("commits.yml")).name).toBe("commits");
  });
});
