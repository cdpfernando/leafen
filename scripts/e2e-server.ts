import { spawn } from "node:child_process";

// `pglite-server --run` splits its command on spaces and runs it with no shell; this runs the rest
// of the arguments as one shell command, so the e2e server can chain migrate, build and start.
const command = process.argv.slice(2).join(" ");
const child = spawn(command, { shell: true, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => child.kill(signal));
}
