import { storageConfig } from "../lib/r2-env.ts";
import { type Storage, s3Storage } from "../lib/storage.ts";
import {
  type Substitute,
  startS3Substitute,
} from "../scripts/s3-substitute-lib.ts";

export const TEST_ORIGIN = "http://127.0.0.1:3100";

/** The substitute of door 5 in process, and the app's storage pointed at it. */
export async function testStorage(
  options: { pageSize?: number } = {},
): Promise<{ substitute: Substitute; storage: Storage }> {
  const substitute = await startS3Substitute({
    accessKeyId: "f3-access-key",
    secretAccessKey: "f3-secret-key",
    bucket: "leafen-teste",
    allowedOrigins: [TEST_ORIGIN],
    pageSize: options.pageSize,
  });
  const storage = s3Storage(
    storageConfig({
      R2_ACCOUNT_ID: "teste",
      R2_ACCESS_KEY_ID: "f3-access-key",
      R2_SECRET_ACCESS_KEY: "f3-secret-key",
      R2_BUCKET: "leafen-teste",
      R2_ENDPOINT: substitute.url,
    }),
  );
  return { substitute, storage };
}
