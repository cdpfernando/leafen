/** The R2 variables `next start` needs (AC 6, door 1); `R2_ENDPOINT` exists only in the gates. */
export const R2_VARIABLES = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
] as const;

type Env = Record<string, string | undefined>;

/** What `next start` prints when it refuses to serve; undefined when every variable has a value. */
export function r2EnvProblem(env: Env): string | undefined {
  const missing = R2_VARIABLES.filter((name) => !env[name]);
  if (missing.length === 0) return undefined;
  return `Variáveis do R2 ausentes ou vazias: ${missing.join(", ")}.`;
}

export type StorageConfig = {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
};

/** The account's R2 endpoint, or `R2_ENDPOINT` when the gates point at the substitute (door 5). */
export function storageConfig(env: Env): StorageConfig {
  const problem = r2EnvProblem(env);
  if (problem) throw new Error(problem);
  return {
    endpoint:
      env.R2_ENDPOINT ||
      `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    accessKeyId: env.R2_ACCESS_KEY_ID as string,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY as string,
    bucket: env.R2_BUCKET as string,
  };
}
