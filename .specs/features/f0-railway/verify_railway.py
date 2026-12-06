#!/usr/bin/env python3
"""Proves the live f0-railway checks against the Railway project `leafen` and cdpfernando/leafen.

Prints one `PASS Cn <claim>` or `FAIL Cn <claim>` line per claim and exits 1 if any fails.

  railway      reads the project through `railway api` and `railway environment config`, the two
               domains over HTTPS, and the repository through `gh` and `git` (C1-C9, C12-C14,
               C16-C18)
  healthcheck  creates the throwaway environment `prova-healthcheck` from `homologacao`, deploys the
               `develop` head, redeploys it with a start command that answers 503 on every path,
               watches the deployment fail while the domain keeps answering, and deletes the
               environment (C10, about 12 minutes)
  sono         waits 15 minutes without a request to either domain, reads both deployments as
               SLEEPING, then wakes each one with GET /api/saude (criteria 13 and 14; proves no
               check since the owner dropped C15; about 17 minutes)

Needs: the Railway CLI (5.x) logged in as the owner, an authenticated `gh`, and `git` with the
`origin` remote. No Railway token is read or written by this script.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request

PROJECT_ID = "f0701732-3611-4f29-8aee-8a04ef086b21"
SERVICE = "leafen"
REPO = "cdpfernando/leafen"
ENVS = {"homologacao": "develop", "producao": "master"}
DOMAINS = {"homologacao": "leafen-homologacao.up.railway.app", "producao": "leafen.up.railway.app"}
HEALTHCHECK_PATH = "/api/saude"
HEALTHCHECK_TIMEOUT = 300
THROWAWAY = "prova-healthcheck"
LIVE = {"SUCCESS", "SLEEPING", "REMOVED"}
FAILED_START = ("node -e \"require('http').createServer((q,r)=>{r.writeHead(503);r.end()})"
                ".listen(process.env.PORT)\"")

failures = 0


def executable(name):
    """The binary to spawn: on Windows an npm shim (`railway.cmd`) would re-quote JSON arguments
    through cmd.exe, so the Railway CLI's own executable beside it is used instead."""
    found = shutil.which(name)
    if found and found.lower().endswith((".cmd", ".ps1")):
        binary = os.path.join(os.path.dirname(found), "node_modules", "@railway", "cli", "bin",
                              f"{name}.exe")
        if os.path.exists(binary):
            return binary
    return found or name


def run(args, check=True):
    args = [executable(args[0]), *args[1:]]
    result = subprocess.run(args, capture_output=True, text=True, encoding="utf-8",
                            errors="replace")
    if check and result.returncode != 0:
        raise RuntimeError(f"{' '.join(args[:3])}: {(result.stderr or result.stdout).strip()[-300:]}")
    return result.stdout


def railway_api(query, variables=None):
    args = ["railway", "api", query, "--compact"]
    if variables is not None:
        args += ["--variables", json.dumps(variables)]
    data = json.loads(run(args))
    if data.get("errors"):
        raise RuntimeError(f"railway api: {data['errors'][0].get('message')}")
    return data["data"]


def gh_api(path):
    return json.loads(run(["gh", "api", path]))


def claim(check_id, text, ok, detail=""):
    global failures
    if not ok:
        failures += 1
    suffix = f" [{detail}]" if detail and not ok else ""
    print(f"{'PASS' if ok else 'FAIL'} {check_id} {text}{suffix}", flush=True)


def proving(check_id, text, fn):
    try:
        ok, detail = fn()
    except Exception as error:  # a claim that cannot be read is a failed claim
        ok, detail = False, f"{type(error).__name__}: {error}"
    claim(check_id, text, ok, detail)


def get(url, timeout=60):
    request = urllib.request.Request(url, headers={"User-Agent": "leafen-verify"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, response.headers.get("content-type", ""), response.read().decode(
                "utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.headers.get("content-type", ""), error.read().decode(
            "utf-8", "replace")


def saude_ok(domain):
    status, _, body = get(f"https://{domain}{HEALTHCHECK_PATH}")
    try:
        parsed = json.loads(body)
    except ValueError:
        parsed = None
    return status == 200 and parsed == {"status": "ok"}, f"{status} {body[:80]!r}"


def home_ok(domain):
    status, content_type, body = get(f"https://{domain}/")
    h1s = re.findall(r"<h1\b[^>]*>(.*?)</h1>", body, re.S)
    ok = (status == 200 and content_type.startswith("text/html") and '<html lang="pt-BR"' in body
          and h1s == ["leafen"])
    return ok, f"{status} {content_type} h1={h1s}"


def project():
    return railway_api(
        "query($p:String!){project(id:$p){environments{edges{node{id name isEphemeral}}}"
        " services{edges{node{id name}}}}}", {"p": PROJECT_ID})["project"]


def environments():
    return {e["node"]["name"]: e["node"] for e in project()["environments"]["edges"]}


def service_id():
    services = [s["node"] for s in project()["services"]["edges"]]
    return next(s["id"] for s in services if s["name"] == SERVICE)


def env_config(name):
    data = json.loads(run(["railway", "environment", "config", "-e", name, "--json"]))
    services = list(data.get("services", {}).values())
    return services[0] if len(services) == 1 else {"_count": len(services)}


def deployments(env_id, first=100):
    data = railway_api(
        "query($s:String!,$e:String!,$n:Int!){deployments(first:$n,input:{serviceId:$s,"
        "environmentId:$e}){edges{node{id status createdAt updatedAt meta}}}}",
        {"s": service_id(), "e": env_id, "n": first})
    return [e["node"] for e in data["deployments"]["edges"]]


def head(branch):
    line = run(["git", "ls-remote", "origin", f"refs/heads/{branch}"]).split()
    return line[0]


def runs_on(sha):
    return gh_api(f"repos/{REPO}/actions/runs?head_sha={sha}&per_page=100")["workflow_runs"]


def all_runs_green(sha):
    runs = runs_on(sha)
    bad = [(r["name"], r["status"], r["conclusion"]) for r in runs
           if r["status"] != "completed" or r["conclusion"] not in ("success", "skipped", "neutral")]
    return bool(runs) and not bad, f"{len(runs)} runs, not green: {bad}"


def deployed(env_name, sha):
    env_id = environments()[env_name]["id"]
    return [d for d in deployments(env_id) if (d.get("meta") or {}).get("commitHash") == sha]


def railway_steps():
    """Steps of the workflows, read as YAML (L-005), that call the Railway CLI or a Railway action."""
    script = (
        "import {parse} from 'yaml'; import {readFileSync, readdirSync} from 'node:fs';"
        "const out = [];"
        "for (const f of readdirSync('.github/workflows')) {"
        r" if (!/\.ya?ml$/.test(f)) continue;"
        " const wf = parse(readFileSync('.github/workflows/' + f, 'utf8'));"
        " for (const [job, def] of Object.entries(wf.jobs ?? {})) {"
        "  if (/railway/i.test(String(def.uses ?? ''))) out.push(f + ':' + job + ':' + def.uses);"
        "  for (const step of def.steps ?? []) {"
        "   const run = String(step.run ?? ''); const uses = String(step.uses ?? '');"
        r"   if (/(^\s*|[;&|(]\s*|\/)railway(\s|$)|@railway\/cli/m.test(run) || /railway/i.test(uses))"
        "    out.push(f + ':' + job + ':' + (step.name ?? uses ?? 'run'));"
        "  }"
        " }"
        "}"
        "console.log(JSON.stringify(out));"
    )
    return json.loads(run(["node", "--input-type=module", "-e", script]))


# ---------------------------------------------------------------- railway

def check_railway():
    envs = environments()

    proving("C1", "the project leafen has exactly the environments homologacao and producao",
            lambda: (sorted(envs) == ["homologacao", "producao"]
                     and not any(e["isEphemeral"] for e in envs.values()), f"{sorted(envs)}"))

    def one_service():
        services = [s["node"]["name"] for s in project()["services"]["edges"]]
        repos = {name: env_config(name).get("source", {}).get("repo") for name in ENVS}
        return services == [SERVICE] and all(r == REPO for r in repos.values()), f"{services} {repos}"
    proving("C1", "the project has one service sourced from cdpfernando/leafen in both environments",
            one_service)

    for name, branch in ENVS.items():
        def trigger(name=name, branch=branch):
            source = env_config(name).get("source", {})
            return source.get("branch") == branch and source.get("checkSuites") is True, f"{source}"
        proving("C2", f"{name} deploys {branch} with Wait for CI", trigger)

    develop, master = head("develop"), head("master")

    # The domains first: a request wakes a sleeping deployment before its status is read.
    proving("C3", "homologacao answers /api/saude with 200 {\"status\":\"ok\"}",
            lambda: saude_ok(DOMAINS["homologacao"]))
    proving("C3", "every workflow run on the develop head concluded success skipped or neutral",
            lambda: all_runs_green(develop))

    def develop_live():
        found = deployed("homologacao", develop)
        return any(d["status"] == "SUCCESS" for d in found), f"{develop[:7]}: {[d['status'] for d in found]}"
    proving("C3", "homologacao has a SUCCESS deployment of the develop head", develop_live)

    def no_develop_in_prod():
        if develop == master:
            return False, "develop and master heads are equal; nothing to observe"
        found = deployed("producao", develop)
        return not found, f"{develop[:7]}: {[d['status'] for d in found]}"
    proving("C4", "producao has no deployment of the develop head", no_develop_in_prod)

    def no_live_red_commit():
        red = set()
        for branch in ENVS.values():
            data = gh_api(f"repos/{REPO}/actions/workflows/gates.yml/runs?event=push&branch={branch}"
                          "&status=failure&per_page=100")
            red |= {r["head_sha"] for r in data["workflow_runs"]}
        live = [(name, d["meta"].get("commitHash", "")[:7], d["status"])
                for name, env in environments().items() for d in deployments(env["id"])
                if d["status"] in LIVE and (d.get("meta") or {}).get("commitHash") in red]
        print(f"C5: {len(red)} commits with a red push gates on develop or master", flush=True)
        return not live, f"{len(red)} red push commits; live: {live}"

    def wait_for_ci_on():
        flags = {name: env_config(name).get("source", {}).get("checkSuites") for name in ENVS}
        return all(flag is True for flag in flags.values()), f"{flags}"
    proving("C5", "Wait for CI is on in both environments", wait_for_ci_on)
    proving("C5", "no SUCCESS deployment of a commit whose push gates failed", no_live_red_commit)

    proving("C6", "homologacao serves the home page", lambda: home_ok(DOMAINS["homologacao"]))

    for name, domain in DOMAINS.items():
        def has_domain(name=name, domain=domain):
            domains = sorted(env_config(name).get("networking", {}).get("serviceDomains", {}))
            return domains == [domain], f"{domains}"
        proving("C7", f"{name} has the domain {domain}", has_domain)

    for name in ENVS:
        def service_healthcheck(name=name):
            deploy = env_config(name).get("deploy", {})
            return (deploy.get("healthcheckPath") == HEALTHCHECK_PATH
                    and deploy.get("healthcheckTimeout") == HEALTHCHECK_TIMEOUT), (
                f"{deploy.get('healthcheckPath')} {deploy.get('healthcheckTimeout')}")
        proving("C8", f"{name} has the healthcheck /api/saude and 300 s in the service",
                service_healthcheck)

    def no_config_file():
        tracked = [p for p in run(["git", "ls-files"]).splitlines()
                   if os.path.basename(p).lower() in ("railway.json", "railway.toml")]
        return not tracked, f"{tracked}"
    proving("C8", "no railway.json or railway.toml is tracked", no_config_file)

    for name in ENVS:
        def healthcheck(name=name):
            env_id = environments()[name]["id"]
            live = [d for d in deployments(env_id, 20) if d["status"] in ("SUCCESS", "SLEEPING")]
            if not live:
                return False, "no live deployment"
            manifest = (live[0].get("meta") or {}).get("serviceManifest", {}).get("deploy", {})
            return (manifest.get("healthcheckPath") == HEALTHCHECK_PATH
                    and manifest.get("healthcheckTimeout") == HEALTHCHECK_TIMEOUT), (
                f"{manifest.get('healthcheckPath')} {manifest.get('healthcheckTimeout')}")
        proving("C9", f"{name} deploys with the healthcheck /api/saude and 300 s", healthcheck)

    proving("C12", "every workflow run on the master head concluded success skipped or neutral",
            lambda: all_runs_green(master))

    def master_serves():
        saude, saude_detail = saude_ok(DOMAINS["producao"])
        home, home_detail = home_ok(DOMAINS["producao"])
        return saude and home, f"{saude_detail}; {home_detail}"
    proving("C12", "producao answers /api/saude with 200 {\"status\":\"ok\"} and serves the home page",
            master_serves)

    def master_live():
        found = deployed("producao", master)
        return any(d["status"] == "SUCCESS" for d in found), f"{master[:7]}: {[d['status'] for d in found]}"
    proving("C12", "producao has a SUCCESS deployment of the master head", master_live)

    def no_master_in_homolog():
        if develop == master:
            return False, "develop and master heads are equal; nothing to observe"
        found = deployed("homologacao", master)
        return not found, f"{master[:7]}: {[d['status'] for d in found]}"
    proving("C13", "homologacao has no deployment of the master head", no_master_in_homolog)

    for name in ENVS:
        def sleeps(name=name):
            config = env_config(name)
            sleep = config.get("deploy", {}).get("sleepApplication")
            telemetry = config.get("variables", {}).get("NEXT_TELEMETRY_DISABLED", {}).get("value")
            return sleep is True and telemetry == "1", f"sleepApplication={sleep} telemetry={telemetry}"
        proving("C14", f"{name} sleeps when idle with Next telemetry off", sleeps)

    def no_secret():
        names = []
        for kind in ("secret", "variable"):
            listed = json.loads(run(["gh", kind, "list", "--repo", REPO, "--json", "name"]))
            names += [item["name"] for item in listed]
        railway = [n for n in names if "RAILWAY" in n.upper()]
        return not railway, f"{railway}"
    proving("C16", "no Railway secret or variable in the repository", no_secret)

    def no_token_in_files():
        assigned = run(["git", "grep", "-nE", r"RAILWAY_(API_)?TOKEN\s*[:=]"], check=False).strip()
        tracked = [p for p in run(["git", "ls-files"]).splitlines() if p.startswith(".railway/")]
        workflows = railway_steps()
        return not assigned and not tracked and not workflows, f"{assigned[:120]} {tracked} {workflows}"
    proving("C16", "no Railway token in a tracked file and no workflow calls Railway", no_token_in_files)

    def no_pr_environment():
        open_prs = json.loads(run(["gh", "pr", "list", "--repo", REPO, "--base", "develop",
                                   "--state", "open", "--json", "number"]))
        if not open_prs:
            return False, "no open PR into develop to observe"
        now = environments()
        flags = railway_api("query($p:String!){project(id:$p){prDeploys botPrEnvironments}}",
                            {"p": PROJECT_ID})["project"]
        ok = (sorted(now) == ["homologacao", "producao"]
              and not any(e["isEphemeral"] for e in now.values())
              and flags["prDeploys"] is False and flags["botPrEnvironments"] is False)
        return ok, f"{len(open_prs)} open PRs; environments {sorted(now)}; {flags}"
    proving("C17", "an open PR has no Railway environment", no_pr_environment)

    def loop_ran_nothing():
        # A PR whose head is this commit (develop -> master) fires implementador and revisor on it
        # too; the ones the push fired are the first of each created after the push gates ended.
        runs = runs_on(develop)
        pushes = [r for r in runs if r["name"] == "gates" and r["event"] == "push"]
        if len(pushes) != 1:
            return False, f"{len(pushes)} push gates runs on {develop[:7]}"
        ended = pushes[0]["updated_at"]
        fired = []
        for name in ("implementador", "revisor"):
            after = sorted((r for r in runs if r["name"] == name and r["event"] == "workflow_run"
                            and r["created_at"] >= ended), key=lambda r: r["created_at"])
            if after:
                fired.append(after[0])
        bad = []
        for r in fired:
            jobs = gh_api(f"repos/{REPO}/actions/runs/{r['id']}/jobs")["jobs"]
            ran = [j["name"] for j in jobs if j["conclusion"] != "skipped"]
            if r["conclusion"] not in ("success", "skipped") or ran:
                bad.append((r["name"], r["id"], r["conclusion"], ran))
        names = sorted(r["name"] for r in fired)
        return names == ["implementador", "revisor"] and not bad, f"{[(r['name'], r['id']) for r in fired]} {bad}"
    proving("C18", "implementador and revisor on the develop head ran no job", loop_ran_nothing)


# ---------------------------------------------------------------- healthcheck

def wait_status(env_id, deployment_id, done, limit):
    start = time.time()
    while time.time() - start < limit:
        found = [d for d in deployments(env_id, 20) if d["id"] == deployment_id]
        if found and found[0]["status"] in done:
            return found[0]
        time.sleep(15)
    raise TimeoutError(f"deployment {deployment_id} did not reach {done} in {limit} s")


def create_environment(name, source):
    for _ in range(12):
        out = run(["railway", "environment", "new", name, "--duplicate", source, "--json"], check=False)
        if '"id"' in out:
            return json.loads(out.strip().splitlines()[-1])["id"]
        time.sleep(15)
    raise RuntimeError(f"could not create {name}: {out[-200:]}")


def deploy(env_id, sha):
    return railway_api(
        "mutation($s:String!,$e:String!,$c:String){serviceInstanceDeployV2(serviceId:$s,"
        "environmentId:$e,commitSha:$c)}", {"s": service_id(), "e": env_id, "c": sha}
    )["serviceInstanceDeployV2"]


def check_healthcheck():
    if THROWAWAY in environments():
        claim("C10", "a deploy whose /api/saude answers 503 fails and the previous keeps serving",
              False, f"{THROWAWAY} already exists")
        return
    env_id = None
    try:
        env_id = create_environment(THROWAWAY, "homologacao")
        domain = railway_api(
            "mutation($i:ServiceDomainCreateInput!){serviceDomainCreate(input:$i){domain}}",
            {"i": {"serviceId": service_id(), "environmentId": env_id, "targetPort": 8080}}
        )["serviceDomainCreate"]["domain"]
        sha = head("develop")
        first = wait_status(env_id, deploy(env_id, sha), {"SUCCESS", "FAILED", "CRASHED"}, 900)
        first_ok, first_detail = saude_ok(domain) if first["status"] == "SUCCESS" else (False, "")
        claim("C10", "the first deployment of the throwaway environment reaches SUCCESS",
              first["status"] == "SUCCESS" and first_ok, f"{first['status']} {first_detail}")
        railway_api(
            "mutation($s:String!,$e:String!,$i:ServiceInstanceUpdateInput!){serviceInstanceUpdate("
            "serviceId:$s,environmentId:$e,input:$i)}",
            {"s": service_id(), "e": env_id, "i": {"startCommand": FAILED_START}})
        broken_id = deploy(env_id, sha)
        started = time.time()
        deploying_at = None
        served, answers = True, 0
        status = None
        while time.time() - started < 1200:
            ok, detail = saude_ok(domain)
            answers += 1
            served = served and ok
            found = [d for d in deployments(env_id, 20) if d["id"] == broken_id]
            status = found[0]["status"] if found else None
            if status == "DEPLOYING" and deploying_at is None:
                deploying_at = time.time()
            if status in ("FAILED", "CRASHED", "SUCCESS", "REMOVED"):
                break
            time.sleep(20)
        elapsed = time.time() - (deploying_at or started)
        broken = [d for d in deployments(env_id, 20) if d["id"] == broken_id]
        manifest = ((broken[0].get("meta") or {}).get("serviceManifest", {}).get("deploy", {})
                    if broken else {})
        claim("C10", "a redeploy answering 503 ends FAILED no sooner than 300 s",
              status == "FAILED" and deploying_at is not None and elapsed >= HEALTHCHECK_TIMEOUT
              and manifest.get("healthcheckPath") == HEALTHCHECK_PATH
              and manifest.get("healthcheckTimeout") == HEALTHCHECK_TIMEOUT,
              f"{status} {elapsed:.0f} s after DEPLOYING; manifest {manifest.get('healthcheckPath')} "
              f"{manifest.get('healthcheckTimeout')}")
        after_ok, after_detail = saude_ok(domain)
        claim("C10", "the domain kept answering /api/saude 200 during and after the failed deploy",
              served and after_ok and answers > 0, f"{answers} probes, after: {after_detail}")
    except Exception as error:
        claim("C10", "the throwaway environment ran the healthcheck proof", False,
              f"{type(error).__name__}: {error}")
    finally:
        if env_id is not None:
            for attempt in range(8):
                out = run(["railway", "environment", "delete", THROWAWAY, "--yes", "--json"],
                          check=False)
                if THROWAWAY not in environments():
                    break
                print(f"delete {THROWAWAY} attempt {attempt + 1}: {out.strip()[-200:]}", flush=True)
                time.sleep(15)
        now = environments()
        claim("C10", "the throwaway environment is deleted and the project is back to two environments",
              sorted(now) == ["homologacao", "producao"], f"{sorted(now)}")


# ---------------------------------------------------------------- sono

def check_sono():
    print("waiting 15 minutes without a request to either domain", flush=True)
    time.sleep(15 * 60)
    for name, domain in DOMAINS.items():
        env_id = environments()[name]["id"]
        before = deployments(env_id, 5)
        active = next((d for d in before if d["status"] in ("SUCCESS", "SLEEPING")), None)
        claim("C15", f"{name} is SLEEPING after 15 minutes without a request",
              active is not None and active["status"] == "SLEEPING",
              f"{active['status'] if active else 'no active deployment'}")
        started = time.time()
        ok, detail = saude_ok(domain)
        took = time.time() - started
        print(f"{name}: first /api/saude after sleep took {took:.1f} s", flush=True)
        claim("C15", f"{name} wakes and answers /api/saude 200 within 60 s",
              ok and took <= 60, f"{detail} in {took:.1f} s")
        after = next((d for d in deployments(env_id, 5) if active and d["id"] == active["id"]), None)
        claim("C15", f"{name} is no longer SLEEPING after the request",
              after is not None and after["status"] != "SLEEPING",
              f"{after['status'] if after else 'deployment gone'}")


def main():
    modes = {"railway": check_railway, "healthcheck": check_healthcheck, "sono": check_sono}
    if len(sys.argv) != 2 or sys.argv[1] not in modes:
        print(f"usage: verify_railway.py {{{'|'.join(modes)}}}", file=sys.stderr)
        return 2
    modes[sys.argv[1]]()
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
