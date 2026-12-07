"""Live proof of C17: a `claude -p` run with --settings '{"disableAllHooks":true}' runs none of the
hooks of .claude/settings.json, and the same run without the flag runs them.

Every hook command of .claude/settings.json, with LEAFEN_HOOKS_TRACE set, writes its event to that
file and does nothing else (scripts/hooks.ts), so the trace says which hooks ran.

Usage: python .specs/features/f0-hooks/verify_hooks.py claude
Prints `PASS C17 <claim>` or `FAIL C17 <claim>` per claim and exits 1 on any FAIL.
"""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
FLAG = '{"disableAllHooks":true}'


def run_claude(extra: list[str]) -> list[str]:
    claude = shutil.which("claude")
    if claude is None:
        raise SystemExit("FAIL C17 the claude CLI is not on PATH")
    with tempfile.TemporaryDirectory() as tmp:
        trace = Path(tmp) / "trace.txt"
        env = {**os.environ, "LEAFEN_HOOKS_TRACE": str(trace)}
        subprocess.run(
            [claude, "-p", "Responda só: ok", "--model", "claude-haiku-5-5", "--max-turns", "1", *extra],
            cwd=ROOT,
            env=env,
            check=True,
            capture_output=True,
            text=True,
            timeout=600,
        )
        return trace.read_text(encoding="utf8").split() if trace.exists() else []


def main() -> int:
    if sys.argv[1:] != ["claude"]:
        print(__doc__)
        return 2
    results = []
    with_flag = run_claude(["--settings", FLAG])
    results.append((with_flag == [], f"claude -p with disableAllHooks runs no hook (trace: {with_flag})"))
    without = run_claude([])
    results.append(("sessao" in without, f"claude -p without the flag runs the SessionStart hook (trace: {without})"))
    for ok, claim in results:
        print(f"{'PASS' if ok else 'FAIL'} C17 {claim}")
    return 0 if all(ok for ok, _ in results) else 1


if __name__ == "__main__":
    sys.exit(main())
