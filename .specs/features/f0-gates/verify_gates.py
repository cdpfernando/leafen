#!/usr/bin/env python3
"""Proves the f0-gates checks: `local` on a clean clone of HEAD, `github` against cdpfernando/leafen.

Prints one `PASS Cn <claim>` or `FAIL Cn <claim>` line per claim and exits 1 if any fails.

  local   clones HEAD into a temp folder, installs with --frozen-lockfile, installs Chromium, runs
          `pnpm gates` once clean and once per planted fault, and reads each run's summary
  github  reads the workflows at HEAD, the rulesets, the PRs, their check runs and job logs via `gh`

Needs: git, pnpm (through corepack), PyYAML, an authenticated `gh` for `github`.
"""
import importlib.util
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import time

import yaml

REPO = "cdpfernando/leafen"
GITHUB_ACTIONS_APP_ID = 15368
GATES = ("biome", "tsc", "vitest", "playwright")
BEFORE_SLICE = "f604578"
HERE = os.path.dirname(os.path.abspath(__file__))
SNAPSHOT = os.path.join(HERE, "rulesets-antes.json")
RULESET_IDS = {"develop": 28720302, "master": 28720304}
SLICE_BRANCH = "feature/f0-gates"
RED_GATES_BRANCH = "prova/gates-vermelho"
RED_COMMITS_BRANCH = "prova/commits-invalido"
BLOCKED_INTO_MASTER = (1, 2, 6)
AGENT_DIRS = (".claude", ".cursor", ".windsurf", ".agents", ".specs")
SUMMARY = re.compile(r"^(biome|tsc|vitest|playwright): (ok|falhou)$")
LOG_PREFIX = re.compile(r"^\S+Z ")  # GitHub job logs start each line with a timestamp

failures = 0


def run(args, cwd=None, check=True, shell=False):
    result = subprocess.run(args, cwd=cwd, capture_output=True, text=True, encoding="utf-8",
                            errors="replace", shell=shell)
    if check and result.returncode != 0:
        shown = args if isinstance(args, str) else " ".join(args[:4])
        raise RuntimeError(f"{shown} exited {result.returncode}: {(result.stderr or result.stdout).strip()[-300:]}")
    return result


def git(*args, cwd=None):
    return run(["git", *args], cwd=cwd).stdout.strip()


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


def summary_of(output):
    """The four summary lines as {gate: ok?} when they are consecutive and in gate order, else None."""
    lines = [LOG_PREFIX.sub("", line).strip() for line in output.splitlines()]
    for i in range(len(lines) - len(GATES) + 1):
        window = [SUMMARY.match(line) for line in lines[i:i + len(GATES)]]
        if all(window) and tuple(m.group(1) for m in window) == GATES:
            return {m.group(1): m.group(2) == "ok" for m in window}
    return None


# ---------------------------------------------------------------- local


def local():
    root = git("rev-parse", "--show-toplevel")
    head = git("rev-parse", "HEAD")
    tmp = tempfile.mkdtemp(prefix="leafen-gates-")
    clone = os.path.join(tmp, "repo")
    env_note = f"{platform.system()} at {head[:7]}"
    try:
        git("clone", "--quiet", "--no-hardlinks", root, clone)
        git("checkout", "--quiet", "--detach", head, cwd=clone)
        run("pnpm install --frozen-lockfile", cwd=clone, shell=True)
        run("pnpm exec playwright install chromium", cwd=clone, shell=True)

        def gates(argv="pnpm gates"):
            r = run(argv, cwd=clone, shell=isinstance(argv, str), check=False)
            return r.returncode, summary_of(r.stdout + r.stderr)

        def planted(files=None, edit=None):
            """Runs `pnpm gates` with the fault in place, then puts the clone back."""
            try:
                for path, content in (files or {}).items():
                    full = os.path.join(clone, path)
                    os.makedirs(os.path.dirname(full), exist_ok=True)
                    with open(full, "w", encoding="utf-8", newline="\n") as f:
                        f.write(content)
                if edit:
                    path, old, new = edit
                    full = os.path.join(clone, path)
                    with open(full, encoding="utf-8") as f:
                        text = f.read()
                    if old not in text:
                        raise RuntimeError(f"{old!r} not in {path}")
                    with open(full, "w", encoding="utf-8", newline="\n") as f:
                        f.write(text.replace(old, new))
                return gates()
            finally:
                git("checkout", "--quiet", "--", ".", cwd=clone)
                git("clean", "-fdq", cwd=clone)

        def only_failed(result, gate):
            code, summary = result
            expected = {g: g != gate for g in GATES}
            return code == 1 and summary == expected, f"exit {code}, summary {summary}"

        # AC 10 names Windows and PowerShell: the clean run goes through PowerShell there.
        on_windows = platform.system() == "Windows"
        shell_used = "powershell" if on_windows else "sh"
        base_code, base_summary = gates(["powershell", "-NoProfile", "-Command", "pnpm gates"] if on_windows else "pnpm gates")
        status = git("status", "--porcelain", cwd=clone)

        @proving("C4", "clean clone prints the four gates ok in order and exits 0")
        def _():
            return base_code == 0 and base_summary == {g: True for g in GATES}, f"exit {base_code}, summary {base_summary}"

        @proving("C10", "pnpm gates exits 0 on Windows on a clean clone of HEAD")
        def _():
            return on_windows and shell_used == "powershell" and base_code == 0, f"{env_note} via {shell_used}, exit {base_code}"

        @proving("C11", "git status is clean after pnpm gates")
        def _():
            return status == "", status[:200]

        unformatted = planted({"scripts/sujo.ts": "export const sujo   =   1\n"})
        debugger = planted({"scripts/depurar.ts": "export function depurar(): void {\n  debugger;\n}\n"})
        type_error = planted({"scripts/tipo.ts": 'export const n: number = "a";\n'})
        junk = {}
        for d in AGENT_DIRS:
            junk[f"{d}/sujo.ts"] = "export const sujo   =   1\n"
            junk[f"{d}/depurar.ts"] = "export function depurar(): void {\n  debugger;\n}\n"
            junk[f"{d}/sujo.json"] = '{"a":1,   "b":[1,2]}'
        failing_test = planted({
            "tests/falha.test.ts": 'import { expect, it } from "vitest";\n\n'
                                   'it("falha de propósito", () => {\n  expect(1).toBe(2);\n});\n',
            **junk,
        })
        changed_h1 = planted(edit=("app/page.tsx", ">leafen</h1>", ">outro</h1>"))

        @proving("C5", "only biome fails: tsc vitest playwright still ok and exit 1")
        def _():
            return only_failed(unformatted, "biome")

        @proving("C5", "only playwright fails: exit 1")
        def _():
            return only_failed(changed_h1, "playwright")

        @proving("C5", "only tsc fails: biome vitest playwright ok and exit 1")
        def _():
            return only_failed(type_error, "tsc")

        @proving("C8", "a failing Vitest test fails the vitest gate")
        def _():
            return only_failed(failing_test, "vitest")

        @proving("C8", "a type error in a ts file fails the tsc gate")
        def _():
            return only_failed(type_error, "tsc")

        @proving("C8", "a changed h1 fails the playwright gate")
        def _():
            return only_failed(changed_h1, "playwright")

        @proving("C8", "an unformatted file fails the biome gate")
        def _():
            return only_failed(unformatted, "biome")

        @proving("C8", "a lint rule broken fails the biome gate")
        def _():
            return only_failed(debugger, "biome")

        @proving("C9", "faults planted in the five agent and spec folders leave biome ok")
        def _():
            code, summary = failing_test
            return summary is not None and summary["biome"] is True, f"exit {code}, summary {summary}"

        @proving("C12", ".gitignore lost no line since develop before this slice")
        def _():
            numstat = git("diff", "--numstat", BEFORE_SLICE, head, "--", ".gitignore", cwd=root)
            removed = int(numstat.split()[1]) if numstat else 0
            return removed == 0, numstat
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---------------------------------------------------------------- github


def api(path):
    return json.loads(run(["gh", "api", path]).stdout)


def workflow(name):
    text = git("show", f"HEAD:.github/workflows/{name}")
    wf = yaml.safe_load(text)
    return wf, wf.get("on", wf.get(True))  # YAML 1.1 reads a bare `on` key as True


def no_filters(trigger):
    return trigger is None or not any(k in trigger for k in ("branches", "branches-ignore", "paths", "paths-ignore"))


def default_types(trigger):
    types = (trigger or {}).get("types")
    return types is None or {"opened", "synchronize", "reopened"} <= set(types)


def only_job(wf):
    jobs = wf.get("jobs", {})
    return list(jobs.values())[0] if len(jobs) == 1 else None


def pr(head, base, state="all"):
    """The most recent PR from `head` into `base`, with its checks and merge state."""
    fields = "number,state,mergeStateStatus,headRefOid,baseRefOid,mergedAt,createdAt,statusCheckRollup"
    for _ in range(6):
        found = json.loads(run(["gh", "pr", "list", "--repo", REPO, "--head", head, "--base", base,
                                "--state", state, "--json", fields]).stdout)
        if not found:
            return None
        latest = max(found, key=lambda p: p["createdAt"])
        if latest["mergeStateStatus"] != "UNKNOWN" or latest["state"] != "OPEN":
            return latest
        time.sleep(5)  # GitHub computes mergeability lazily
    return latest


def checks_of(p):
    """{check name: conclusion} of the Actions check runs on the PR's head."""
    return {c.get("name"): c.get("conclusion") for c in p["statusCheckRollup"] if c.get("__typename") == "CheckRun"}


def check_run(sha, name):
    runs = api(f"repos/{REPO}/commits/{sha}/check-runs?check_name={name}&per_page=100")["check_runs"]
    runs = [r for r in runs if r["app"]["id"] == GITHUB_ACTIONS_APP_ID]
    return max(runs, key=lambda r: r["started_at"]) if runs else None


def job_log(check):
    return run(["gh", "api", f"repos/{REPO}/actions/jobs/{check['id']}/logs"]).stdout


def github():
    head = git("rev-parse", "HEAD")
    git("fetch", "--quiet", "origin")
    gates_wf, gates_on = workflow("gates.yml")
    commits_wf, commits_on = workflow("commits.yml")
    sets = {name: api(f"repos/{REPO}/rulesets/{rid}") for name, rid in RULESET_IDS.items()}
    with open(SNAPSHOT, encoding="utf-8") as f:
        before = json.load(f)
    slice_pr = pr(SLICE_BRANCH, "develop")

    def required(ruleset):
        for r in ruleset.get("rules", []):
            if r["type"] == "required_status_checks":
                return r["parameters"]
        return None

    def steps(job):
        return job.get("steps", [])

    def run_index(job, needle):
        for i, s in enumerate(steps(job)):
            if needle in str(s.get("run", "")):
                return i
        return -1

    @proving("C13", "gates workflow runs pnpm gates on every pull_request")
    def _():
        job = only_job(gates_wf)
        trigger = gates_on.get("pull_request", "absent")
        if trigger == "absent" or not no_filters(trigger) or not default_types(trigger) or job is None:
            return False, f"pull_request={trigger} jobs={list(gates_wf.get('jobs', {}))}"
        node = [s for s in steps(job) if str(s.get("uses", "")).startswith("actions/setup-node")]
        install = run_index(job, "pnpm install --frozen-lockfile")
        browser = next((i for i, s in enumerate(steps(job))
                        if "playwright install" in str(s.get("run", "")) and "chromium" in str(s.get("run", ""))), -1)
        gate = next((i for i, s in enumerate(steps(job)) if str(s.get("run", "")).strip() == "pnpm gates"), -1)
        ok = (job.get("name") == "gates" and node and node[0].get("with", {}).get("node-version-file") == ".nvmrc"
              and -1 < install < browser < gate)
        return ok, f"name={job.get('name')} install={install} browser={browser} gates={gate}"

    @proving("C13", "gates check on the slice PR passed and its log has the four lines")
    def _():
        if slice_pr is None:
            return False, "no slice PR"
        check = check_run(slice_pr["headRefOid"], "gates")
        if check is None or check["conclusion"] != "success":
            return False, f"gates {check and check['conclusion']}"
        summary = summary_of(job_log(check))
        return summary == {g: True for g in GATES}, f"log summary {summary}"

    @proving("C14", "gates workflow runs on push to develop and master")
    def _():
        push = gates_on.get("push") or {}
        ok = sorted(push.get("branches", [])) == ["develop", "master"] and not any(
            k in push for k in ("branches-ignore", "paths", "paths-ignore", "tags"))
        return ok, str(push)

    @proving("C14", "gates passed on the develop tip from a push")
    def _():
        tip = git("rev-parse", "origin/develop")
        runs = api(f"repos/{REPO}/actions/runs?head_sha={tip}&event=push&per_page=100")["workflow_runs"]
        done = [r["conclusion"] for r in runs if r["name"] == "gates" and r["head_sha"] == tip]
        return "success" in done, f"{tip[:7]} push runs {done}"

    @proving("C15", "a failing Vitest test fails gates and blocks the PR into develop")
    def _():
        red = pr(RED_GATES_BRANCH, "develop", state="open")
        if red is None:
            return False, "no open PR"
        files = [f["filename"] for f in api(f"repos/{REPO}/pulls/{red['number']}/files")]
        check = check_run(red["headRefOid"], "gates")
        summary = summary_of(job_log(check)) if check else None
        expected = {g: g != "vitest" for g in GATES}
        ok = (files == ["tests/prova-vermelha.test.ts"] and check["conclusion"] == "failure" and summary == expected
              and checks_of(red).get("commits") == "SUCCESS" and red["mergeStateStatus"] == "BLOCKED")
        return ok, f"files={files} gates={check and check['conclusion']} summary={summary} " \
                   f"commits={checks_of(red).get('commits')} merge={red['mergeStateStatus']}"

    @proving("C15", "the slice PR with gates and commits green was merged")
    def _():
        if slice_pr is None:
            return False, "no slice PR"
        c = checks_of(slice_pr)
        ok = slice_pr["state"] == "MERGED" and c.get("gates") == "SUCCESS" and c.get("commits") == "SUCCESS"
        return ok, f"state={slice_pr['state']} checks={c}"

    @proving("C16", "develop requires gates and commits from GitHub Actions")
    def _():
        got = [(c["context"], c.get("integration_id")) for c in (required(sets["develop"]) or {}).get("required_status_checks", [])]
        return got == [("gates", GITHUB_ACTIONS_APP_ID), ("commits", GITHUB_ACTIONS_APP_ID)], str(got)

    @proving("C16", "master requires release-guard gates and commits from GitHub Actions")
    def _():
        got = [(c["context"], c.get("integration_id")) for c in (required(sets["master"]) or {}).get("required_status_checks", [])]
        want = [("release-guard", GITHUB_ACTIONS_APP_ID), ("gates", GITHUB_ACTIONS_APP_ID), ("commits", GITHUB_ACTIONS_APP_ID)]
        return got == want, str(got)

    @proving("C16", "every other ruleset field equals the snapshot")
    def _():
        def strip(ruleset):
            copy = json.loads(json.dumps(ruleset))
            copy.pop("updated_at", None)
            copy["rules"] = [r for r in copy.get("rules", []) if r["type"] != "required_status_checks"]
            return copy

        diffs = []
        for name in RULESET_IDS:
            if strip(sets[name]) != strip(before[name]):
                diffs.append(name)
            old = dict(required(before[name]) or {"strict_required_status_checks_policy": False,
                                                    "do_not_enforce_on_create": False})
            new = dict(required(sets[name]) or {})
            old.pop("required_status_checks", None)
            new.pop("required_status_checks", None)
            if old != new:
                diffs.append(f"{name} check settings {old} -> {new}")
        return not diffs, "; ".join(diffs)

    @proving("C17", "neither ruleset requires the branch to be up to date")
    def _():
        got = {n: (required(s) or {}).get("strict_required_status_checks_policy") for n, s in sets.items()}
        return got == {"develop": False, "master": False}, str(got)

    @proving("C22", "a new push to a PR cancels its running gates and pushes never cancel")
    def _():
        c = gates_wf.get("concurrency") or {}
        ok = (c.get("group") == "gates-${{ github.event.pull_request.number || github.ref }}"
              and c.get("cancel-in-progress") == "${{ github.event_name == 'pull_request' }}")
        return ok, str(c)

    @proving("C18", "commits workflow lints base..head on every pull_request")
    def _():
        job = only_job(commits_wf)
        trigger = commits_on.get("pull_request", "absent")
        if trigger == "absent" or not no_filters(trigger) or not default_types(trigger) or job is None:
            return False, f"pull_request={trigger} jobs={list(commits_wf.get('jobs', {}))}"
        checkout = [s for s in steps(job) if str(s.get("uses", "")).startswith("actions/checkout")]
        lint = [s for s in steps(job) if str(s.get("run", "")).startswith("pnpm commits")]
        ok = (job.get("name") == "commits" and checkout and checkout[0].get("with", {}).get("fetch-depth") == 0
              and len(lint) == 1 and lint[0]["run"].strip() == 'pnpm commits "$BASE_SHA" "$HEAD_SHA"'
              and lint[0].get("env") == {"BASE_SHA": "${{ github.event.pull_request.base.sha }}",
                                         "HEAD_SHA": "${{ github.event.pull_request.head.sha }}"})
        return ok, f"name={job.get('name')} checkout={checkout} lint={lint}"

    @proving("C18", "commits check on the slice PR passed")
    def _():
        c = checks_of(slice_pr) if slice_pr else {}
        return c.get("commits") == "SUCCESS", str(c)

    @proving("C19", "an invalid middle commit fails commits naming only its sha and rule and blocks the PR")
    def _():
        red = pr(RED_COMMITS_BRANCH, "develop", state="open")
        if red is None:
            return False, "no open PR"
        commits = api(f"repos/{REPO}/pulls/{red['number']}/commits")
        shas = [c["sha"] for c in commits]
        headers = [c["commit"]["message"].splitlines()[0] for c in commits]
        check = check_run(red["headRefOid"], "commits")
        log = job_log(check) if check else ""
        lines = [LOG_PREFIX.sub("", line).strip() for line in log.splitlines()]
        failing = {line.split(":")[0] for line in lines if re.match(r"^[0-9a-f]{40}: falhou ", line)}
        passing = {line.split(":")[0] for line in lines if re.match(r"^[0-9a-f]{40}: ok$", line)}
        ok = (len(shas) == 3 and headers[1] == "feat: Adiciona galeria"
              and check["conclusion"] == "failure"
              and any(line.startswith(f"{shas[1]}: falhou [subject-case] ") for line in lines)
              and failing == {shas[1]} and passing == {shas[0], shas[2]}
              and checks_of(red).get("gates") == "SUCCESS" and red["mergeStateStatus"] == "BLOCKED")
        return ok, f"headers={headers} commits={check and check['conclusion']} failing={failing} " \
                   f"gates={checks_of(red).get('gates')} merge={red['mergeStateStatus']}"

    @proving("C20", "verify_repo.py C20 expects release-guard gates and commits on master")
    def _():
        path = os.path.join(HERE, "..", "f0-repositorio", "verify_repo.py")
        spec = importlib.util.spec_from_file_location("verify_repo", path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        want = [("release-guard", GITHUB_ACTIONS_APP_ID), ("gates", GITHUB_ACTIONS_APP_ID), ("commits", GITHUB_ACTIONS_APP_ID)]
        return module.MASTER_REQUIRED_CHECKS == want, str(module.MASTER_REQUIRED_CHECKS)

    @proving("C21", "the release PR into master passed release-guard gates and commits")
    def _():
        release = pr("develop", "master")
        if release is None or slice_pr is None or not slice_pr["mergedAt"]:
            return False, "no release PR, or the slice is not merged"
        if release["createdAt"] < slice_pr["mergedAt"]:
            return False, f"latest release PR #{release['number']} predates the slice merge"
        c = checks_of(release)
        want = {"release-guard": "SUCCESS", "gates": "SUCCESS", "commits": "SUCCESS"}
        return {k: c.get(k) for k in want} == want, f"#{release['number']} {c}"

    @proving("C21", "PRs 1 2 and 6 into master stay blocked")
    def _():
        got = {}
        for n in BLOCKED_INTO_MASTER:
            for _ in range(6):
                p = json.loads(run(["gh", "pr", "view", str(n), "--repo", REPO, "--json", "state,mergeStateStatus,baseRefName"]).stdout)
                if p["mergeStateStatus"] != "UNKNOWN":
                    break
                time.sleep(5)
            got[n] = (p["state"], p["baseRefName"], p["mergeStateStatus"])
        return all(v == ("OPEN", "master", "BLOCKED") for v in got.values()), str(got)

    @proving("C10", "gates concluded success on ubuntu on the tree of HEAD")
    def _():
        runs = api(f"repos/{REPO}/actions/runs?head_sha={head}&per_page=100")["workflow_runs"]
        gates_runs = [r for r in runs if r["name"] == "gates" and r["head_sha"] == head and r["conclusion"] == "success"]
        for r in gates_runs:
            if r["event"] == "push":
                return True, ""
            for p in r.get("pull_requests", []):
                base = p["base"]["sha"]
                if run(["git", "merge-base", "--is-ancestor", base, head], check=False).returncode == 0:
                    return True, ""
        return False, f"{head[:7]}: {[(r['event'], r['conclusion']) for r in runs if r['name'] == 'gates']}"


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in ("local", "github"):
        print("usage: verify_gates.py local|github", file=sys.stderr)
        return 2
    local() if sys.argv[1] == "local" else github()
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
