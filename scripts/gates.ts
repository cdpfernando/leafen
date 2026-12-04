import { spawnSync } from "node:child_process";
import { GATES, runGates, summarize } from "./gates-lib.ts";

const results = runGates(GATES, (command) => {
  console.log(`\n=== ${command}`);
  const run = spawnSync(command, { shell: true, stdio: "inherit" });
  return run.status ?? 1;
});

const { lines, exitCode } = summarize(results);
console.log(`\n${lines.join("\n")}`);
process.exit(exitCode);
