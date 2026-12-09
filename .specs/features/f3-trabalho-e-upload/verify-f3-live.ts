// Live proofs of F3 that no gate can run (checks C1, C2, C4, C5, C7 and C66):
//   node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts r2 homologacao
//   node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts railway homologacao
//   node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts previews
//   node .specs/features/f3-trabalho-e-upload/verify-f3-live.ts homologacao
// `homologacao` reads homologacao.md, written by whoever walks S5 in homologacao (C67, C68): one
// row per job of the 50-photo batches with its counts, and the preview timing of a 15 MB JPEG.
// `r2` reads the buckets with `wrangler` (logged in to the owner's account) and probes them with
// each environment's key, from R2_ACCOUNT_ID and R2_{HOMOLOGACAO,PRODUCAO}_{ACCESS_KEY_ID,SECRET_ACCESS_KEY}.
// `railway` reads the variables of the project `leafen` with the Railway CLI.
// `r2 producao` and `railway producao` are DT-002 (AD-043), run before `develop` goes to `master`:
// the same claims for `leafen-producao`, and C3, which needs both environments' keys.
// Each line is `PASS <check> <claim>` or `FAIL <check> <claim>: <why>`; any FAIL exits 1.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { s3Client, s3Storage } from "../../../lib/storage.ts";

const here = import.meta.dirname;
let failed = false;
function report(check: string, claim: string, problem: string | undefined) {
  if (problem) {
    failed = true;
    console.log(`FAIL ${check} ${claim}: ${problem}`);
  } else console.log(`PASS ${check} ${claim}`);
}

const ENVIRONMENTS = [
  {
    name: "homologacao",
    bucket: "leafen-homologacao",
    origin: "https://leafen-homologacao.up.railway.app",
    keyVar: "R2_HOMOLOGACAO",
  },
  {
    name: "producao",
    bucket: "leafen-producao",
    origin: "https://leafen.up.railway.app",
    keyVar: "R2_PRODUCAO",
  },
] as const;

const RAILWAY_PROJECT = "f0701732-3611-4f29-8aee-8a04ef086b21";
type Environment = (typeof ENVIRONMENTS)[number];

function shell(command: string, args: string[]): string {
  return execFileSync(command, args, {
    encoding: "utf8",
    shell: process.platform === "win32",
  });
}

function config(env: Environment, bucket: string) {
  const id = process.env[`${env.keyVar}_ACCESS_KEY_ID`];
  const secret = process.env[`${env.keyVar}_SECRET_ACCESS_KEY`];
  const account = process.env.R2_ACCOUNT_ID;
  if (!id || !secret || !account)
    throw new Error(
      `R2_ACCOUNT_ID, ${env.keyVar}_ACCESS_KEY_ID and ${env.keyVar}_SECRET_ACCESS_KEY are needed`,
    );
  return {
    endpoint: `https://${account}.r2.cloudflarestorage.com`,
    accessKeyId: id,
    secretAccessKey: secret,
    bucket,
  };
}

async function attempt(fn: () => Promise<string | undefined>) {
  try {
    return await fn();
  } catch (error) {
    return String((error as Error).message ?? error).split("\n")[0];
  }
}

async function r2(env: Environment) {
  report(
    "C1",
    `${env.bucket} has no public URL and the CORS of door 1 for ${env.origin}`,
    await attempt(async () => {
      const devUrl = shell("npx", ["wrangler", "r2", "bucket", "dev-url", "get", env.bucket]);
      if (!/disabled/i.test(devUrl)) return `r2.dev: ${devUrl.trim()}`;
      const domains = shell("npx", ["wrangler", "r2", "bucket", "domain", "list", env.bucket]);
      if (/\.[a-z]{2,}\b/i.test(domains.replace(/r2\.cloudflarestorage\.com/g, "")) && !/no custom domains/i.test(domains))
        return `custom domain: ${domains.trim()}`;
      const cors = shell("npx", ["wrangler", "r2", "bucket", "cors", "list", env.bucket]);
      const origins = cors.match(/https?:\/\/[^\s"',\]]+/g) ?? [];
      if (origins.length !== 1 || origins[0] !== env.origin)
        return `origins ${JSON.stringify(origins)}`;
      for (const part of ["PUT", "GET", "Content-Type", "ETag", "3600"])
        if (!cors.includes(part)) return `CORS lacks ${part}`;
      if (/DELETE|POST|HEAD/.test(cors)) return "CORS allows another method";
      return undefined;
    }),
  );

  const [homolog, prod] = ENVIRONMENTS;
  const probe = `verify-f3/${Date.now()}`;
  if (env.name === "producao") {
    report(
      "C3",
      "the homologacao key cannot write to leafen-producao",
      await attempt(async () => {
        const url = await s3Storage(config(homolog, prod.bucket)).signUpload(`${probe}/cross`, "image/jpeg");
        const put = await fetch(url, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: new Uint8Array([0xff, 0xd8, 0xff]) });
        if (put.status !== 403) return `PUT answered ${put.status}`;
        const own = await s3Storage(config(prod, prod.bucket)).size(`${probe}/cross`);
        return own === undefined ? undefined : "the object exists";
      }),
    );
    report(
      "C3",
      "the producao key cannot read leafen-homologacao",
      await attempt(async () => {
        const key = `${probe}/read`;
        await s3Storage(config(homolog, homolog.bucket)).write(key, new Uint8Array([1]), "image/jpeg");
        const url = await s3Storage(config(prod, homolog.bucket)).signRead(key);
        const got = await fetch(url);
        await s3Storage(config(homolog, homolog.bucket)).remove([key]);
        return got.status === 403 ? undefined : `GET answered ${got.status}`;
      }),
    );
  }

  const own = config(env, env.bucket);
  const storage = s3Storage(own);
  const key = `${probe}/preview.jpg`;
  report(
    "C4",
    `${env.bucket} refuses an unsigned GET and an expired read URL`,
    await attempt(async () => {
      await storage.write(key, new Uint8Array([0xff, 0xd8, 0xff]), "image/jpeg");
      try {
        const bare = await fetch(`${own.endpoint}/${env.bucket}/${key}`);
        const bareBody = new Uint8Array(await bare.arrayBuffer());
        if (bare.status !== 400 || !new TextDecoder().decode(bareBody).includes("<Code>InvalidArgument</Code>"))
          return `unsigned GET answered ${bare.status}`;
        if (bareBody[0] === 0xff && bareBody[1] === 0xd8) return "unsigned GET returned the object";
        const short = await getSignedUrl(s3Client(own), new GetObjectCommand({ Bucket: env.bucket, Key: key }), { expiresIn: 1 });
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const late = await fetch(short);
        return late.status === 403 && (await late.text()).includes("<Code>ExpiredRequest</Code>")
          ? undefined
          : `expired URL answered ${late.status}`;
      } finally {
        await storage.remove([key]);
      }
    }),
  );
  report(
    "C5",
    `${env.bucket} answers the preflight only for its own origin`,
    await attempt(async () => {
      const url = await storage.signUpload(`${probe}/cors`, "image/jpeg");
      const preflight = (origin: string) =>
        fetch(url, { method: "OPTIONS", headers: { Origin: origin, "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "content-type" } });
      const other = (await preflight("https://exemplo.invalid")).headers.get("access-control-allow-origin");
      if (other) return `exemplo.invalid got ${other}`;
      const mine = (await preflight(env.origin)).headers.get("access-control-allow-origin");
      return mine === env.origin ? undefined : `own origin got ${mine}`;
    }),
  );

  if (env.name !== "homologacao") return;
  report(
    "C7",
    "leafen-homologacao refuses a PUT with another Content-Type and accepts the signed one",
    await attempt(async () => {
      const key = `${probe}/tipo`;
      const url = await storage.signUpload(key, "image/jpeg");
      const wrong = await fetch(url, { method: "PUT", headers: { "Content-Type": "image/png" }, body: new Uint8Array([1]) });
      if (wrong.status !== 403) return `image/png answered ${wrong.status}`;
      if ((await storage.size(key)) !== undefined) return "the refused PUT stored the object";
      const right = await fetch(url, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: new Uint8Array([1]) });
      await storage.remove([key]);
      return right.status === 200 ? undefined : `image/jpeg answered ${right.status}`;
    }),
  );
  report(
    "C7",
    "leafen-homologacao refuses an upload URL past 3600 s",
    await attempt(async () => {
      const key = `${probe}/velha`;
      const url = await getSignedUrl(
        s3Client(own),
        new PutObjectCommand({ Bucket: own.bucket, Key: key, ContentType: "image/jpeg" }),
        { expiresIn: 3600, signingDate: new Date(Date.now() - 3_601_000), signableHeaders: new Set(["content-type"]) },
      );
      const late = await fetch(url, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: new Uint8Array([1]) });
      if (late.status !== 403) return `answered ${late.status}`;
      return (await storage.size(key)) === undefined ? undefined : "stored the object";
    }),
  );
}

function railway(env: Environment) {
  report(
    "C2",
    `${env.name} has the four R2 variables, R2_BUCKET ${env.bucket} and no R2_ENDPOINT`,
    (() => {
      try {
        const vars = JSON.parse(
          shell("railway", ["variables", "--project", RAILWAY_PROJECT, "--service", "leafen", "--environment", env.name, "--json"]),
        ) as Record<string, string>;
        for (const name of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"])
          if (!vars[name]) return `${name} is missing or empty`;
        if (vars.R2_BUCKET !== env.bucket) return `R2_BUCKET is ${vars.R2_BUCKET}`;
        if ("R2_ENDPOINT" in vars) return "R2_ENDPOINT is set";
        return undefined;
      } catch (error) {
        return String((error as Error).message).split("\n")[0];
      }
    })(),
  );
}

function previews() {
  const dir = join(here, "previews");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".jpg")) : [];
  const sources = existsSync(join(dir, "SOURCES.md")) ? readFileSync(join(dir, "SOURCES.md"), "utf8") : "";
  const listed = files.filter((f) => sources.includes(f));
  const withLogo = sources.split("\n").filter((l) => /com logo/i.test(l) && files.some((f) => l.includes(f)));
  report(
    "C66",
    "three previews, one with a logo and two without, with their sources",
    files.length !== 3
      ? `${files.length} previews in ${dir}`
      : listed.length !== 3
        ? "a preview has no source in SOURCES.md"
        : withLogo.length !== 1
          ? `${withLogo.length} marked "com logo"`
          : !/licen/i.test(sources)
            ? "no licence noted"
            : undefined,
  );
  const checks = readFileSync(join(here, "checks.md"), "utf8");
  const settled = checks.split("\n").find((l) => l.startsWith("- **Settled mid-build:**")) ?? "";
  report(
    "C66",
    "the owner's approval is recorded in their words",
    /AC 46/.test(settled) && /user: "[^"]+"/.test(settled) ? undefined : "no approval of the previews on the Settled mid-build line",
  );
}

function homologacao() {
  const file = join(here, "homologacao.md");
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  const cells = (id: string) =>
    text
      .split(/\r?\n/)
      .filter((l) => l.startsWith(`| ${id} |`))
      .map((l) => l.split("|").map((c) => c.trim()));
  // | C67 | <phone or desktop> | <ready> | <uploading> | <upright with watermark: yes/no> |
  const batches = cells("C67");
  report(
    "C67",
    "100 photos ready in homologacao, upright with the watermark, none uploading",
    !text
      ? "no homologacao.md: the walk in homologacao has not happened"
      : batches.length !== 2
        ? `${batches.length} batches recorded, 2 expected (phone at 360 px, desktop at 1280 px)`
        : batches.some((b) => b[3] !== "50" || b[4] !== "0" || b[5] !== "yes")
          ? "a batch is not 50 ready, 0 uploading, upright with the watermark"
          : undefined,
  );
  // | C68 | <milliseconds> |
  const timing = cells("C68")[0];
  report(
    "C68",
    "the preview of a 15 MB JPEG answered within 5 s in homologacao",
    !timing
      ? "no timing recorded in homologacao.md"
      : Number(timing[2]) > 5000 || !Number.isFinite(Number(timing[2]))
        ? `${timing[2]} ms`
        : undefined,
  );
}

const mode = process.argv[2];
const target = ENVIRONMENTS.find((e) => e.name === process.argv[3]);
if (mode === "r2" && target) await r2(target);
else if (mode === "railway" && target) railway(target);
else if (mode === "previews") previews();
else if (mode === "homologacao") homologacao();
else {
  console.error("use: r2 <homologacao|producao> | railway <homologacao|producao> | previews | homologacao");
  process.exit(2);
}
process.exit(failed ? 1 : 0);
