#!/usr/bin/env python3
"""Proves the f0-repositorio checks against git and cdpfernando/leafen on GitHub.

Prints one `PASS Cn <claim>` or `FAIL Cn <claim>` line per claim and exits 1 if any fails.
It never prints a commit e-mail outside the allowlist, so its output can be committed.
Needs: git with the `origin` remote, an authenticated `gh`, PyYAML, and bash for the release-guard script.
"""
import json
import os
import re
import shutil
import subprocess
import sys

import yaml

REPO = "cdpfernando/leafen"
OWNER = "cdpfernando"
NOREPLY = "19779796+cdpfernando@users.noreply.github.com"
GITHUB_NOREPLY = "noreply@github.com"
BRANCHES = ("master", "develop")
RENAMED = ("AGENTS.md", "README.md", "docs/PRD.md", "docs/ROADMAP.md")
SKILL_DIRS = (".claude/skills", ".cursor/skills", ".windsurf/skills")
SKILLS = ("best-practices", "the-judge", "tlc-discover", "tlc-implement", "tlc-plan", "tlc-spec-lean")
BASELINE_TREES = [
    ("83413b061ea45f46b14849e48a6df432b8ae4fbf", "chore: esqueleto do repositório"),
    ("8477bcc227b372a4d0aa615dd27b5cb5214b3429", "docs: PRD e roadmap da versão 1"),
]
RENAME_SUBJECT = "docs: renomeia o projeto para leafen"
GITHUB_ACTIONS_APP_ID = 15368
MASTER_REQUIRED_CHECKS = [(name, GITHUB_ACTIONS_APP_ID) for name in ("release-guard", "gates", "commits")]
PULL_REFS = "refs/prs"
GITHUB_MERGE = re.compile(r"^Merge pull request #\d+ from cdpfernando/\S+$")
CONVENTIONAL = re.compile(r"^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^()\s]+\))?!?: \S.*$")

failures = 0


def run(*args, check=True, env=None):
    result = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", env=env)
    if check and result.returncode != 0:
        raise RuntimeError(f"{' '.join(args[:3])} exited {result.returncode}: {result.stderr.strip()[:200]}")
    return result


def git(*args):
    return run("git", *args).stdout


def api(path):
    return json.loads(run("gh", "api", path).stdout)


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


def tree_files(ref):
    return set(git("ls-tree", "-r", "--name-only", f"origin/{ref}").splitlines())


def show(ref, path):
    return git("show", f"origin/{ref}:{path}")


def rulesets():
    found = {}
    for summary in api(f"repos/{REPO}/rulesets"):
        full = api(f"repos/{REPO}/rulesets/{summary['id']}")
        found[full["name"]] = full
    return found


def rule(ruleset, rule_type):
    return next((r for r in ruleset.get("rules", []) if r["type"] == rule_type), None)


def pr_for(head, base="master"):
    prs = json.loads(run(
        "gh", "pr", "list", "--repo", REPO, "--base", base, "--head", head, "--state", "all",
        "--json", "number,state,mergeStateStatus,statusCheckRollup,headRepositoryOwner",
    ).stdout)
    prs = [p for p in prs if p["headRepositoryOwner"]["login"] == OWNER]
    if not prs:
        raise RuntimeError(f"no PR {head} -> {base}")
    return max(prs, key=lambda p: p["number"])


def guard_conclusion(pr):
    runs = [c for c in pr["statusCheckRollup"]
            if c.get("name") == "release-guard" and c.get("workflowName") == "release-guard"]
    return runs[-1].get("conclusion") if runs else None


def guard_exit(head_ref, head_repo, base_repo=REPO):
    env = dict(os.environ, HEAD_REF=head_ref, HEAD_REPO=head_repo, BASE_REPO=base_repo)
    return run(shutil.which("bash"), ".github/scripts/release-guard.sh", check=False, env=env).returncode


def main():
    git("fetch", "--quiet", "--prune", "origin")
    git("fetch", "--quiet", "--prune", "origin", f"+refs/pull/*:{PULL_REFS}/*")
    trees = {b: tree_files(b) for b in BRANCHES}

    # S1 - public repository with the history and the skills

    @proving("C1", "visibility PUBLIC")
    def _():
        vis = json.loads(run("gh", "repo", "view", REPO, "--json", "visibility").stdout)["visibility"]
        return vis == "PUBLIC", vis

    @proving("C2", "every commit e-mail on every remote branch and pull ref is allowlisted")
    def _():
        pull_refs = git("for-each-ref", "--format=%(refname)", PULL_REFS).split()
        lines = git("log", "--remotes=origin", f"--glob={PULL_REFS}/*", "--format=%ae%n%ce").splitlines()
        bad = [e for e in lines if e not in (NOREPLY, GITHUB_NOREPLY)]
        return bool(lines) and bool(pull_refs) and not bad, f"{len(bad)} e-mail fields outside the allowlist, {len(pull_refs)} pull refs"

    @proving("C3", "oldest two commits on master keep subject and tree")
    def _():
        oldest = [tuple(l.split(" ", 1)) for l in git("log", "--reverse", "--format=%T %s", "origin/master").splitlines()[:2]]
        root_parents = git("rev-list", "--max-parents=0", "origin/master").split()
        return oldest == BASELINE_TREES and len(root_parents) == 1, str(oldest)

    @proving("C4", "local user.email is the noreply")
    def _():
        email = run("git", "config", "--local", "user.email", check=False).stdout.strip()
        return email == NOREPLY, "local user.email differs"

    @proving("C5", "renamed files tracked on master and develop and clean")
    def _():
        dirty = git("status", "--porcelain", "--", *RENAMED).strip()
        for b in BRANCHES:
            for path in RENAMED:
                text = show(b, path)
                with open(path, encoding="utf-8") as fh:
                    if fh.read().replace("\r\n", "\n") != text:
                        return False, f"{b}:{path} differs from the working tree"
                if "galeria-entrega" in text:
                    return False, f"{b}:{path} has the old name"
            for path in ("AGENTS.md", "README.md", "docs/PRD.md"):
                if "leafen" not in show(b, path).splitlines()[0]:
                    return False, f"{b}:{path} title is not leafen"
        return dirty == "", f"porcelain: {dirty}"

    @proving("C6", "18 SKILL.md with references and scripts and the skill lock tracked")
    def _():
        untracked = git("ls-files", "--others", "--exclude-standard", "--", *SKILL_DIRS, ".agents").split()
        local = set(git("ls-files", "--", *SKILL_DIRS, ".agents").splitlines())
        for b in BRANCHES:
            skill_mds = {p for p in trees[b] if p.endswith("/SKILL.md") and p.startswith(SKILL_DIRS)}
            expected = {f"{d}/{s}/SKILL.md" for d in SKILL_DIRS for s in SKILLS}
            if skill_mds != expected:
                return False, f"{b}: {len(skill_mds)} SKILL.md, missing {sorted(expected - skill_mds)[:3]}"
            if ".agents/.skill-lock.json" not in trees[b]:
                return False, f"{b}: no skill lock"
            if not local <= trees[b]:
                return False, f"{b}: {len(local - trees[b])} local files not on the branch"
        subdirs = [p for p in local if "/references/" in p or "/scripts/" in p]
        return not untracked and subdirs, f"{len(untracked)} untracked, {len(subdirs)} in references/scripts"

    @proving("C7", "STATE.md and plan.md tracked")
    def _():
        need = {".specs/STATE.md", ".specs/features/f0-repositorio/plan.md"}
        return all(need <= trees[b] for b in BRANCHES), "missing on a branch"

    @proving("C8", "AGENTS.md CLAUDE.md .gitignore lose no line since the rename")
    def _():
        base = git("log", "--format=%H", "--fixed-strings", f"--grep={RENAME_SUBJECT}", "origin/master").split()
        if len(base) != 1:
            return False, f"{len(base)} rename commits"
        for b in BRANCHES:
            numstat = git("diff", "--numstat", base[0], f"origin/{b}", "--", "AGENTS.md", "CLAUDE.md", ".gitignore")
            removed = sum(int(line.split("\t")[1]) for line in numstat.splitlines())
            if removed:
                return False, f"{b}: {removed} removed lines"
        return True, ""

    @proving("C9", "every commit subject on the remote is Conventional or a GitHub PR merge")
    def _():
        subjects = git("log", "--remotes=origin", "--format=%s").splitlines()
        bad = [s for s in subjects if not (CONVENTIONAL.match(s) or GITHUB_MERGE.match(s))]
        return bool(subjects) and not bad, f"{bad[:3]}"

    @proving("C10", "no precisa-humano in PRD and the F0 design, revisao-humano instead")
    def _():
        for b in BRANCHES:
            for path in ("docs/PRD.md", ".design/f0-fundacao.md"):
                text = show(b, path)
                if "precisa-humano" in text or "revisao-humano" not in text:
                    return False, f"{b}:{path}"
        return True, ""

    @proving("C11", "the F0 design tracked")
    def _():
        return all(".design/f0-fundacao.md" in trees[b] for b in BRANCHES), "missing"

    @proving("C12", "*.backup ignores the skill lock backup")
    def _():
        lines = [l.strip() for l in show("master", ".gitignore").splitlines()]
        ignored = run("git", "check-ignore", "-q", ".agents/.skill-lock.json.backup", check=False).returncode == 0
        listed = ".agents/.skill-lock.json.backup" in git("status", "--porcelain", "--untracked-files=all")
        return "*.backup" in lines and ignored and not listed, f"line={'*.backup' in lines} ignored={ignored} listed={listed}"

    # S2 - develop and master protected

    @proving("C13", "develop and master exist, develop from master, default develop")
    def _():
        heads = git("ls-remote", "--heads", "origin").split()
        if not {"refs/heads/master", "refs/heads/develop"} <= set(heads):
            return False, "a branch is missing"
        # every commit only on master is a merge whose second parent is already on develop
        for sha in git("rev-list", "origin/develop..origin/master").split():
            parents = git("rev-list", "--parents", "-n", "1", sha).split()[1:]
            if len(parents) != 2 or run("git", "merge-base", "--is-ancestor", parents[1], "origin/develop", check=False).returncode:
                return False, f"{sha[:7]} on master did not come from develop"
        default = api(f"repos/{REPO}")["default_branch"]
        return default == "develop", default

    for branch in BRANCHES:
        @proving("C14", f"direct push to {branch} rejected and tip unchanged")
        def _(branch=branch):
            tip = git("ls-remote", "origin", f"refs/heads/{branch}").split()[0]
            git("fetch", "--quiet", "origin", branch)
            probe = git("commit-tree", f"{tip}^{{tree}}", "-p", tip, "-m", "test: push direto recusado").strip()
            pushed = run("git", "push", "--porcelain", "origin", f"{probe}:refs/heads/{branch}", check=False)
            after = git("ls-remote", "origin", f"refs/heads/{branch}").split()[0]
            said = "rule violations" in (pushed.stdout + pushed.stderr).lower()
            return pushed.returncode != 0 and said and after == tip, f"rc={pushed.returncode} rule={said} moved={after != tip}"

    @proving("C15", "release-guard passes on the develop PR into master")
    def _():
        pr = pr_for("develop")
        conclusion = guard_conclusion(pr)
        mergeable = pr["state"] != "OPEN" or pr["mergeStateStatus"] == "CLEAN"
        return conclusion == "SUCCESS" and mergeable, f"#{pr['number']} {conclusion} {pr['mergeStateStatus']}"

    @proving("C15", "release-guard script accepts develop from this repository")
    def _():
        code = guard_exit("develop", REPO)
        return code == 0, f"exit {code}"

    for head in ("feature/x", "develop-hotfix"):
        @proving("C16", f"release-guard fails and merge blocked on the {head} PR into master")
        def _(head=head):
            pr = pr_for(head)
            conclusion = guard_conclusion(pr)
            return pr["state"] == "OPEN" and conclusion == "FAILURE" and pr["mergeStateStatus"] == "BLOCKED", \
                f"#{pr['number']} {pr['state']} {conclusion} {pr['mergeStateStatus']}"

    for head_ref, head_repo, case in (
        ("feature/x", REPO, "feature/x"),
        ("develop-hotfix", REPO, "develop-hotfix"),
        ("Develop", REPO, "Develop"),
        ("develop", "outsider/leafen", "develop from a fork"),
        ("", REPO, "empty head"),
    ):
        @proving("C16", f"release-guard script rejects {case}")
        def _(head_ref=head_ref, head_repo=head_repo):
            code = guard_exit(head_ref, head_repo)
            return code == 1, f"exit {code}"

    @proving("C23", "release-guard on develop runs on pull_request_target with no PR checkout")
    def _():
        workflow = yaml.safe_load(show("develop", ".github/workflows/release-guard.yml"))
        triggers = workflow.get("on", workflow.get(True))  # YAML 1.1 reads a bare `on` as True
        steps = [step for job in workflow["jobs"].values() for step in job.get("steps", [])]
        foreign_checkout = [step.get("uses") for step in steps if {"ref", "repository"} & set(step.get("with") or {})]
        head_in_run = [step.get("name") for step in steps if "pull_request.head" in str(step.get("run", ""))]
        only_target = isinstance(triggers, dict) and set(triggers) == {"pull_request_target"}
        return only_target and not foreign_checkout and not head_in_run, \
            f"triggers={list(triggers) if isinstance(triggers, dict) else triggers} checkout={foreign_checkout} run={head_in_run}"

    @proving("C23", "a PR into master that rewrites the guard to pass still fails and is blocked")
    def _():
        pr = pr_for("guard-bypass")
        script = run("git", "show", "origin/guard-bypass:.github/scripts/release-guard.sh", check=False).stdout
        rewritten = "exit 0" in script and "exit 1" not in script
        named = [c for c in pr["statusCheckRollup"] if c.get("name") == "release-guard"]
        real = [c for c in named if c.get("workflowName") == "release-guard"]
        decoys = [c for c in named if c.get("workflowName") != "release-guard" and c.get("conclusion") == "SUCCESS"]
        # the decoy reports SUCCESS after the real FAILURE, so "latest result wins" would unblock the merge
        decoy_last = bool(real and decoys) and max(c["completedAt"] for c in decoys) > max(c["completedAt"] for c in real)
        conclusion = guard_conclusion(pr)
        return rewritten and decoy_last and pr["state"] == "OPEN" and conclusion == "FAILURE" and pr["mergeStateStatus"] == "BLOCKED", \
            f"#{pr['number']} rewritten={rewritten} decoy_last={decoy_last} {pr['state']} {conclusion} {pr['mergeStateStatus']}"

    @proving("C24", "an active Actions policy allows only pull_request_target for release-guard.yml")
    def _():
        policies = [api(f"repos/{REPO}/actions/policies/{p['id']}")
                    for p in api(f"repos/{REPO}/actions/policies")["policies"] if p.get("source_type") == "Repository"]
        matching = [p for p in policies
                    if p["enforcement"] == "active"
                    and p.get("conditions") == {"workflow_path": {"include": [".github/workflows/release-guard.yml"], "exclude": []}}
                    and p.get("rules") == [{"type": "restrict_action_events", "parameters": {"allowed_events": ["pull_request_target"]}}]]
        return len(policies) == 1 and len(matching) == 1, f"{len(policies)} repository policies, {len(matching)} matching"

    repo = api(f"repos/{REPO}")
    sets = rulesets()

    @proving("C17", "only merge commit in the repository and in both rulesets")
    def _():
        flags = (repo["allow_merge_commit"], repo["allow_squash_merge"], repo["allow_rebase_merge"])
        methods = {b: (rule(sets[b], "pull_request") or {}).get("parameters", {}).get("allowed_merge_methods") for b in BRANCHES}
        return flags == (True, False, False) and all(m == ["merge"] for m in methods.values()), f"{flags} {methods}"

    @proving("C18", "0 approving reviews required in both rulesets")
    def _():
        counts = {b: (rule(sets[b], "pull_request") or {}).get("parameters", {}).get("required_approving_review_count") for b in BRANCHES}
        return all(c == 0 for c in counts.values()), str(counts)

    @proving("C19", "cdpfernando is the only collaborator with write triage or admin")
    def _():
        collaborators = api(f"repos/{REPO}/collaborators?per_page=100")
        writers = sorted(c["login"] for c in collaborators
                         if any(c["permissions"].get(k) for k in ("admin", "maintain", "push", "triage")))
        invites = api(f"repos/{REPO}/invitations")
        return writers == [OWNER] and invites == [], f"{writers} invites={len(invites)}"

    @proving("C20", "both rulesets active with no bypass, no force-push, no deletion")
    def _():
        for b in BRANCHES:
            s = sets.get(b)
            if s is None:
                return False, f"no ruleset {b}"
            ok = (s["enforcement"] == "active" and s["target"] == "branch"
                  and s.get("bypass_actors") == [] and s.get("current_user_can_bypass") == "never"
                  and s["conditions"]["ref_name"]["include"] == [f"refs/heads/{b}"]
                  and all(rule(s, t) for t in ("pull_request", "non_fast_forward", "deletion")))
            if not ok:
                return False, f"{b}: {s['enforcement']} bypass={s.get('bypass_actors')} can_bypass={s.get('current_user_can_bypass')}"
        checks = (rule(sets["master"], "required_status_checks") or {}).get("parameters", {}).get("required_status_checks", [])
        bound = [(c["context"], c.get("integration_id")) for c in checks]
        return bound == MASTER_REQUIRED_CHECKS, f"master checks {bound}"

    @proving("C21", "labels ia and revisao-humano, no precisa-humano")
    def _():
        labels = api(f"repos/{REPO}/labels?per_page=100")
        created = sorted(l["name"] for l in labels if not l["default"])
        absent = all(l["name"] != "precisa-humano" for l in labels)
        return created == ["ia", "revisao-humano"] and absent, str(created)

    @proving("C22", "fork PR workflows need approval for all external contributors")
    def _():
        policy = api(f"repos/{REPO}/actions/permissions/fork-pr-contributor-approval")["approval_policy"]
        return policy == "all_external_contributors", policy

    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
