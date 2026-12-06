#!/usr/bin/env python3
"""Proves the live f0-revisor checks against cdpfernando/leafen through `gh`.

Prints one `PASS Cn <claim>` or `FAIL Cn <claim>` line per claim and exits 1 if any fails.

  github  reads the repository's Actions workflow permissions and the develop and master rulesets
          (C11), the `revisor` workflow on develop (C28), and the first PR by claude[bot] into
          develop created after the PR that merged feature/f0-revisor: its reviews, its `gates` and
          `commits` runs and the `implementador` runs dispatched for it (C23)

Needs: an authenticated `gh`.
"""
import json
import re
import subprocess
import sys

REPO = "cdpfernando/leafen"
AGENT = "claude[bot]"
REVIEWER = "github-actions[bot]"
SLICE_BRANCH = "feature/f0-revisor"
DIACRITICS = re.compile(r"[áàâãéêíóôõúç]", re.I)
PORTUGUESE_WORDS = re.compile(r"\b(não|é|que|de|do|da|com|para|sem)\b", re.I)
FOOTER = "\n\n---\n\n"
LOG_PREFIX = re.compile(r"^\S+Z ")

failures = 0


def gh_api(path):
    result = subprocess.run(["gh", "api", path], capture_output=True, text=True, encoding="utf-8",
                            errors="replace")
    if result.returncode != 0:
        raise RuntimeError(f"gh api {path}: {(result.stderr or result.stdout).strip()[-300:]}")
    return json.loads(result.stdout)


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


def slice_merged_at():
    pulls = paged(f"repos/{REPO}/pulls?state=closed&base=develop")
    merged = [p["merged_at"] for p in pulls if p["head"]["ref"] == SLICE_BRANCH and p["merged_at"]]
    return min(merged) if merged else None


def first_agent_pr():
    merged_at = slice_merged_at()
    if merged_at is None:
        raise RuntimeError(f"no merged PR from {SLICE_BRANCH} into develop yet")
    pulls = paged(f"repos/{REPO}/pulls?state=all&base=develop&sort=created&direction=asc")
    after = [p for p in pulls if p["user"]["login"] == AGENT and p["created_at"] > merged_at]
    if not after:
        raise RuntimeError(f"no PR by {AGENT} into develop created after {merged_at}")
    return after[0]


def green_heads(pr):
    """Commits of the PR where the latest gates and commits pull_request runs both succeeded."""
    green = set()
    for commit in paged(f"repos/{REPO}/pulls/{pr['number']}/commits"):
        runs = gh_api(f"repos/{REPO}/actions/runs?event=pull_request&head_sha={commit['sha']}")
        latest = {}
        for run in runs["workflow_runs"]:
            if run["name"] in ("gates", "commits"):
                if run["name"] not in latest or run["id"] > latest[run["name"]]["id"]:
                    latest[run["name"]] = run
        if len(latest) == 2 and all(r["conclusion"] == "success" for r in latest.values()):
            green.add(commit["sha"])
    return green


def revisor_reviews(pr):
    return [r for r in paged(f"repos/{REPO}/pulls/{pr['number']}/reviews")
            if r["user"]["login"] == REVIEWER]


def first_review_on_green(pr):
    green = green_heads(pr)
    reviews = [r for r in revisor_reviews(pr) if r["commit_id"] in green]
    if not reviews:
        raise RuntimeError(f"PR #{pr['number']}: no review of {REVIEWER} on a green head "
                           f"({len(green)} green heads)")
    return reviews[0]


def main():
    if sys.argv[1:] != ["github"]:
        sys.exit("usage: verify_revisor.py github")

    @proving("C11", "the GITHUB_TOKEN can approve and workflow permissions stay read")
    def _():
        perms = gh_api(f"repos/{REPO}/actions/permissions/workflow")
        ok = (perms.get("can_approve_pull_request_reviews") is True
              and perms.get("default_workflow_permissions") == "read")
        return ok, json.dumps(perms)

    @proving("C11", "the develop and master rulesets require no approving review")
    def _():
        found = {}
        for summary in gh_api(f"repos/{REPO}/rulesets"):
            if summary["name"] in ("develop", "master"):
                ruleset = gh_api(f"repos/{REPO}/rulesets/{summary['id']}")
                counts = [r["parameters"]["required_approving_review_count"]
                          for r in ruleset["rules"] if r["type"] == "pull_request"]
                found[summary["name"]] = counts
        ok = sorted(found) == ["develop", "master"] and all(c == [0] for c in found.values())
        return ok, json.dumps(found)

    @proving("C28", "revisor is active on develop and ran from workflow_run")
    def _():
        workflow = gh_api(f"repos/{REPO}/actions/workflows/revisor.yml")
        runs = gh_api(f"repos/{REPO}/actions/workflows/revisor.yml/runs?event=workflow_run")
        ok = workflow["state"] == "active" and runs["total_count"] > 0
        return ok, f"state {workflow['state']}, {runs['total_count']} runs"

    @proving("C23", "the first claude PR after the slice has a review of github-actions[bot] on a green head")
    def _():
        pr = first_agent_pr()
        review = first_review_on_green(pr)
        return True, f"PR #{pr['number']} review {review['id']}"

    @proving("C23", "the review is written in Portuguese")
    def _():
        review = first_review_on_green(first_agent_pr())
        body = review["body"] or ""
        # Only the-judge's summary: the Revisor's own footer is always Portuguese.
        summary = body.rsplit(FOOTER, 1)[0] if FOOTER in body else body
        tldr = re.split(r"\n## ", summary.split("TL;DR", 1)[-1], maxsplit=1)[0]
        prose = re.sub(r"`[^`\n]*`", " ", re.sub(r"```.*?```", " ", tldr, flags=re.S))
        ok = ("TL;DR" in summary and DIACRITICS.search(prose) is not None
              and len(PORTUGUESE_WORDS.findall(prose)) >= 2)
        return ok, prose[:160]

    @proving("C23", "a review without APPROVE dispatched a round of implementador")
    def _():
        pr = first_agent_pr()
        review = first_review_on_green(pr)
        if review["state"] == "APPROVED":
            return True, "approved: no round owed"
        commits = paged(f"repos/{REPO}/pulls/{pr['number']}/commits")
        idx = next(i for i, c in enumerate(commits) if c["sha"] == review["commit_id"])
        if any((c.get("author") or {}).get("login") != AGENT for c in commits[:idx + 1]):
            return True, "mode comentário (a human commit): no round owed"
        title = f"rodada de revisão no PR #{pr['number']}"
        runs = paged(f"repos/{REPO}/actions/workflows/implementador.yml/runs?event=workflow_dispatch",
                     "workflow_runs")
        candidates = [r for r in runs if r["display_title"] == title
                      and r["created_at"] >= review["submitted_at"]]
        needle = f"review {review['id']} de {REVIEWER} no PR #{pr['number']}"
        for run in candidates:
            for job in gh_api(f"repos/{REPO}/actions/runs/{run['id']}/jobs")["jobs"]:
                log = subprocess.run(["gh", "api", f"repos/{REPO}/actions/jobs/{job['id']}/logs"],
                                     capture_output=True, text=True, encoding="utf-8",
                                     errors="replace").stdout
                if any(needle in LOG_PREFIX.sub("", line) for line in log.splitlines()):
                    return True, f"run {run['id']}"
        return False, f"{len(candidates)} runs titled {title!r}, none naming {needle!r}"

    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
