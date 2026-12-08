import { startS3Substitute } from "./s3-substitute-lib.ts";

// The storage of the gates and of `pnpm dev` (door 5), on a port of its own:
//   node scripts/s3-substitute.ts --port 9100 --origin http://127.0.0.1:3100
// Point the app at it with R2_ENDPOINT and the same four R2 values.
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 ? (process.argv[at + 1] ?? fallback) : fallback;
}

const substitute = await startS3Substitute({
  port: Number(arg("port", "9100")),
  bucket: process.env.R2_BUCKET || "leafen-local",
  accessKeyId: process.env.R2_ACCESS_KEY_ID || "local-access-key",
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "local-secret-key",
  allowedOrigins: arg("origin", "http://localhost:3000").split(","),
});
console.log(`substituto do R2 em ${substitute.url}`);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    substitute.close().finally(() => process.exit(0));
  });
}
