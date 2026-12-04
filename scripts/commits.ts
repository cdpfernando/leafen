import { lintRange, report } from "./commits-lib.ts";

const [base, head] = process.argv.slice(2);
if (!base || !head) {
  console.error("uso: pnpm commits <base-sha> <head-sha>");
  process.exit(2);
}

const { lines, exitCode } = report(await lintRange(base, head, process.cwd()));
console.log(lines.join("\n"));
process.exit(exitCode);
