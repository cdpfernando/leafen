import { APP_PORT } from "./f2-env.ts";

/** The storage of the e2e run (door 5): the substitute, started by the e2e server beside the app. */
export const S3_PORT = 9100;
export const APP_ORIGIN = `http://127.0.0.1:${APP_PORT}`;
/** Test-only values: the substitute checks signatures with these, and nothing else exists. */
export const R2_ENV = {
  R2_ACCOUNT_ID: "e2e-account",
  R2_ACCESS_KEY_ID: "e2e-access-key",
  R2_SECRET_ACCESS_KEY: "e2e-secret-key",
  R2_BUCKET: "leafen-e2e",
  R2_ENDPOINT: `http://127.0.0.1:${S3_PORT}`,
} as const;
