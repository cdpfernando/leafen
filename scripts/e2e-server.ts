import { spawn } from "node:child_process";
import { startS3Substitute } from "./s3-substitute-lib.ts";

// `pglite-server --run` splits its command on spaces and runs it with no shell; this runs the rest
// of the arguments as one shell command, so the e2e server can chain migrate, build and start.
// With E2E_S3_SUBSTITUTE set, the storage of the gates (door 5) runs in this process beside it, at
// R2_ENDPOINT, with the same R2 values the app gets, and CORS for E2E_APP_ORIGIN.
if (process.env.E2E_S3_SUBSTITUTE) {
  const endpoint = new URL(process.env.R2_ENDPOINT ?? "");
  await startS3Substitute({
    host: endpoint.hostname,
    port: Number(endpoint.port),
    bucket: process.env.R2_BUCKET ?? "",
    accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
    allowedOrigins: [process.env.E2E_APP_ORIGIN ?? ""],
  });
}
const command = process.argv.slice(2).join(" ");
const child = spawn(command, { shell: true, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => child.kill(signal));
}
