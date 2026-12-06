#!/usr/bin/env python3
"""Proves the live f0-implementador checks against cdpfernando/leafen through `gh`.

Prints one `PASS Cn <claim>` or `FAIL Cn <claim>` line per claim and exits 1 if any fails.

  github  reads the proof issue (label `ia`, body citing the f0-saude plan), the PR the agent
          opened for it, the `implementador`, `gates` and `commits` runs and their job logs, and
          the workflow as it is on `develop`

Needs: an authenticated `gh`, PyYAML.
"""
import base64
import json
import re
import subprocess
import sys
from datetime import datetime, timedelta

import yaml

REPO = "cdpfernando/leafen"
OWNER = REPO.split("/")[0]
PLAN = ".specs/features/f0-saude/plan.md"
AGENT = "claude[bot]"
AGENT_EMAIL = "209825114+claude[bot]@users.noreply.github.com"
WORKFLOW = "implementador.yml"
LOG_PREFIX = re.compile(r"^\S+Z ")

failures = 0


def gh_api(path, raw=False):
    result = subprocess.run(["gh", "api", path], capture_output=True, text=True, encoding="utf-8",
                            errors="replace")
    if result.returncode != 0:
        raise RuntimeError(f"gh api {path}: {(result.stderr or result.stdout).strip()[-300:]}")
    return result.stdout if raw else json.loads(result.stdout)


def paged(path, key=None):
    items, page = [], 1
    while True:
        sep = "&" if "?" in path else "?"
        data = gh_api(f"{path}{sep}per_page=100&page={page}")
        batch = data[key] if key else data
        items.extend(batch)
        if len(batch) < 100:
            return items
        page += 1


def claim(check_id, text, ok, detail=""):
    global failures
    if not ok:
        failures += 1
    suffix = f" [{detail}]" if detail and not ok else ""
    print(f"{'PASS' if ok else 'FAIL'} {check_id} {text}{suffix}", flush=True)


def proving(check_id, text):
    def wrap(fn):
        try:
            ok, detail = fn()
        except Exception as exc:  # a crash is a failed claim, never a skipped one
            ok, detail = False, f"error: {exc}"
        claim(check_id, text, ok, detail)
    return wrap


def when(stamp):
    return datetime.fromisoformat(stamp.replace("Z", "+00:00"))


def job_log(job_id):
    text = gh_api(f"repos/{REPO}/actions/jobs/{job_id}/logs", raw=True)
    return [LOG_PREFIX.sub("", line).rstrip() for line in text.splitlines()]


def jobs_of(run_id):
    return gh_api(f"repos/{REPO}/actions/runs/{run_id}/jobs")["jobs"]


def implementador_runs(event):
    return paged(f"repos/{REPO}/actions/workflows/{WORKFLOW}/runs?event={event}", "workflow_runs")


def proof_issue():
    issues = [i for i in paged(f"repos/{REPO}/issues?state=all&labels=ia")
              if "pull_request" not in i and PLAN in (i.get("body") or "")]
    if len(issues) != 1:
        raise RuntimeError(f"{len(issues)} issues with label ia cite {PLAN}")
    return issues[0]


def issue_run(issue):
    """The `issues` run whose `issue` job ran (not skipped) for the proof issue."""
    for run in implementador_runs("issues"):
        if run["display_title"] != issue["title"]:
            continue
        job = next((j for j in jobs_of(run["id"]) if j["name"] == "issue"), None)
        if job and job["conclusion"] != "skipped":
            return run, job
    raise RuntimeError("no implementador issues run whose issue job ran")


def proof_pr(issue):
    branch = f"feature/issue-{issue['number']}"
    pulls = paged(f"repos/{REPO}/pulls?state=all&head={OWNER}:{branch}")
    if len(pulls) != 1:
        raise RuntimeError(f"{len(pulls)} PRs from {branch}")
    return gh_api(f"repos/{REPO}/pulls/{pulls[0]['number']}")


def ci_runs_on(sha):
    runs = paged(f"repos/{REPO}/actions/runs?head_sha={sha}&event=pull_request", "workflow_runs")
    return {name: [r for r in runs if r["name"] == name] for name in ("gates", "commits")}


def github():
    issue = proof_issue()
    number = issue["number"]
    pr = proof_pr(issue)
    commits = paged(f"repos/{REPO}/pulls/{pr['number']}/commits")

    @proving("C12", "the proof issue run concluded success")
    def _():
        run, job = issue_run(issue)
        decided = any(line.startswith(f"implementador: run - {PLAN}") for line in job_log(job["id"]))
        return (run["conclusion"] == "success" and job["conclusion"] == "success" and decided,
                f"run {run['id']} {run['conclusion']}, job {job['conclusion']}, decided run {decided}")

    @proving("C12", "one PR from feature/issue-N into develop by claude[bot] citing the plan and Closes")
    def _():
        body = pr.get("body") or ""
        ok = (pr["user"]["login"] == AGENT and pr["base"]["ref"] == "develop"
              and pr["head"]["ref"] == f"feature/issue-{number}" and PLAN in body
              and re.search(rf"(?m)^Closes #{number}\s*$", body) is not None)
        return ok, f"PR #{pr['number']} by {pr['user']['login']} base {pr['base']['ref']}"

    @proving("C12", "the PR branch starts at the develop head of the run")
    def _():
        run, _job = issue_run(issue)
        first = gh_api(f"repos/{REPO}/commits/{commits[0]['sha']}")
        parents = [p["sha"] for p in first["parents"]]
        return parents == [run["head_sha"]], f"first commit parents {parents}, run on {run['head_sha']}"

    @proving("C12", "the issue has a comment with the PR link")
    def _():
        comments = paged(f"repos/{REPO}/issues/{number}/comments")
        return any(pr["html_url"] in (c.get("body") or "") for c in comments), pr["html_url"]

    @proving("C12", "gates and commits passed on the PR head without a re-run")
    def _():
        runs = ci_runs_on(pr["head"]["sha"])
        ok = all(len(rs) == 1 and rs[0]["conclusion"] == "success" and rs[0]["run_attempt"] == 1
                 for rs in runs.values())
        return ok, {n: [(r["conclusion"], r["run_attempt"]) for r in rs] for n, rs in runs.items()}

    @proving("C12", "the PR was merged into develop and closed the issue")
    def _():
        state = gh_api(f"repos/{REPO}/issues/{number}")
        # The REST close event of an issue closed by a PR merge has no commit_id; GraphQL names
        # the closer.
        query = ("query($n:Int!){repository(owner:\"%s\",name:\"%s\"){issue(number:$n){timelineItems("
                 "itemTypes:[CLOSED_EVENT],last:10){nodes{... on ClosedEvent{closer{... on PullRequest"
                 "{number}}}}}}}}") % tuple(REPO.split("/"))
        result = subprocess.run(["gh", "api", "graphql", "-f", f"query={query}", "-F", f"n={number}"],
                                capture_output=True, text=True, encoding="utf-8", check=True)
        nodes = json.loads(result.stdout)["data"]["repository"]["issue"]["timelineItems"]["nodes"]
        by_merge = any((n.get("closer") or {}).get("number") == pr["number"] for n in nodes)
        ok = pr["merged_at"] is not None and pr["base"]["ref"] == "develop" and state["state"] == "closed" and by_merge
        return ok, f"merged_at {pr['merged_at']}, issue {state['state']}, closed by merge {by_merge}"

    @proving("C13", "every commit of the proof PR is by claude[bot] with the 209825114 e-mail")
    def _():
        bad = []
        for c in commits:
            git = c["commit"]
            ok = (git["author"]["name"] == AGENT and git["author"]["email"] == AGENT_EMAIL
                  and git["committer"]["name"] == AGENT and git["committer"]["email"] == AGENT_EMAIL
                  and (c.get("author") or {}).get("login") == AGENT)
            if not ok:
                bad.append(c["sha"][:7])
        return bool(commits) and not bad, f"{len(commits)} commits, off: {bad}"

    @proving("C24", "implementador ran from workflow_run on the proof PR head")
    def _():
        upstream = [r for rs in ci_runs_on(pr["head"]["sha"]).values() for r in rs]
        downstream = implementador_runs("workflow_run")
        missing = []
        for up in upstream:
            done = when(up["updated_at"])
            if not any(done - timedelta(minutes=1) <= when(d["created_at"]) <= done + timedelta(minutes=10)
                       for d in downstream):
                missing.append(up["name"])
        return bool(upstream) and not missing, f"no implementador run after {missing}"

    @proving("C26", "a dispatch with a foreign review_id concluded success and named review_id")
    def _():
        for run in implementador_runs("workflow_dispatch"):
            for job in jobs_of(run["id"]):
                if job["name"] != "rodada":
                    continue
                lines = job_log(job["id"])
                if any(re.match(rf"implementador: refuse - review_id \d+ não pertence ao PR #{pr['number']}$", l)
                       for l in lines):
                    agent = [s for s in job["steps"] if s["name"] == "agente na branch do PR"]
                    ran = any(s["conclusion"] not in ("skipped", None) for s in agent)
                    return run["conclusion"] == "success" and not ran, f"run {run['id']} {run['conclusion']}, agent ran {ran}"
        return False, "no dispatch run refused a foreign review_id"

    @proving("C27", "implementador is active on develop with workflow_dispatch")
    def _():
        meta = gh_api(f"repos/{REPO}/actions/workflows/{WORKFLOW}")
        content = gh_api(f"repos/{REPO}/contents/.github/workflows/{WORKFLOW}?ref=develop")
        wf = yaml.safe_load(base64.b64decode(content["content"]).decode("utf-8"))
        on = wf.get("on", wf.get(True))
        inputs = (on.get("workflow_dispatch") or {}).get("inputs") or {}
        ok = meta["state"] == "active" and wf["name"] == "implementador" and sorted(inputs) == ["pr", "review_id"]
        return ok, f"state {meta['state']}, inputs {sorted(inputs)}"


def main():
    if sys.argv[1:] != ["github"]:
        print("usage: verify_implementador.py github", file=sys.stderr)
        return 2
    github()
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
