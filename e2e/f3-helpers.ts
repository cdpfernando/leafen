import {
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { Page } from "@playwright/test";
import sharp from "sharp";
import { query } from "./f2-helpers.ts";
import { R2_ENV } from "./f3-env.ts";

const s3 = new S3Client({
  region: "auto",
  endpoint: R2_ENV.R2_ENDPOINT,
  forcePathStyle: true,
  credentials: {
    accessKeyId: R2_ENV.R2_ACCESS_KEY_ID,
    secretAccessKey: R2_ENV.R2_SECRET_ACCESS_KEY,
  },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

/** The keys under `prefix` in the e2e bucket, read through the same S3 API the app uses. */
export async function keysUnder(prefix: string): Promise<string[]> {
  const page = await s3.send(
    new ListObjectsV2Command({ Bucket: R2_ENV.R2_BUCKET, Prefix: prefix }),
  );
  return (page.Contents ?? []).map((object) => object.Key as string).sort();
}

export async function putObject(key: string, bytes: Uint8Array) {
  await s3.send(
    new PutObjectCommand({
      Bucket: R2_ENV.R2_BUCKET,
      Key: key,
      Body: bytes,
      ContentType: "image/jpeg",
    }),
  );
}

/** Every deletion of a key containing `text` fails until `clearFaults` (substitute control). */
export async function failDeletes(text: string) {
  await fetch(`${R2_ENV.R2_ENDPOINT}/__control/fail-delete`, {
    method: "POST",
    body: text,
  });
}

export async function clearFaults() {
  await fetch(`${R2_ENV.R2_ENDPOINT}/__control/clear-faults`, {
    method: "POST",
  });
}

export function jobPrefix(photographerId: string, jobId: string) {
  return `photographers/${photographerId}/jobs/${jobId}/`;
}

export async function createJob(
  photographerId: string,
  options: {
    clientName?: string;
    clientEmail?: string;
    packageSize?: number;
    createdAt?: string;
    status?: string;
  } = {},
): Promise<string> {
  const [row] = await query<{ id: string }>(
    `insert into job (photographer_id, client_name, client_email, package_size, status, created_at)
     values ($1, $2, $3, $4, $5, coalesce($6::timestamptz, now())) returning id`,
    [
      photographerId,
      options.clientName ?? "Clara Mendes",
      options.clientEmail ?? "clara.mendes@email.com.br",
      options.packageSize ?? 30,
      options.status ?? "draft",
      options.createdAt ?? null,
    ],
  );
  return row.id;
}

export async function addPhoto(
  jobId: string,
  fileName: string,
  status: "uploading" | "ready" | "failed",
  byteSize = 1000,
): Promise<string> {
  const [row] = await query<{ id: string }>(
    "insert into photo (job_id, file_name, byte_size, status) values ($1, $2, $3, $4) returning id",
    [jobId, fileName, byteSize, status],
  );
  return row.id;
}

/** A `ready` photo with its original and preview in the bucket. */
export async function readyPhoto(
  photographerId: string,
  jobId: string,
  fileName: string,
  original: Buffer,
): Promise<string> {
  const id = await addPhoto(jobId, fileName, "ready", original.length);
  const base = `${jobPrefix(photographerId, jobId)}photos/${id}/`;
  await putObject(`${base}original`, original);
  await putObject(
    `${base}preview.jpg`,
    await sharp(original).resize(200).jpeg().toBuffer(),
  );
  return id;
}

export async function photos(jobId: string) {
  return query<{ id: string; file_name: string; status: string }>(
    "select id, file_name, status from photo where job_id = $1 order by file_name",
    [jobId],
  );
}

/** A real JPEG of `width` × `height` in one colour. */
export function jpeg(
  width = 64,
  height = 48,
  colour = { r: 153, g: 70, b: 38 },
): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: colour } })
    .jpeg()
    .toBuffer();
}

/** A HEIC's first bytes, then filler: what a phone exports by default. */
export function heic(): Buffer {
  return Buffer.concat([
    Buffer.from([0, 0, 0, 0x18]),
    Buffer.from("ftypheic"),
    Buffer.alloc(500, 7),
  ]);
}

/** Files for a file chooser, by name. */
export type Upload = { name: string; mimeType: string; buffer: Buffer };
export const asJpeg = (name: string, buffer: Buffer): Upload => ({
  name,
  mimeType: "image/jpeg",
  buffer,
});

/** Chooses `files` through "Selecionar fotos", as she would. */
export async function selectPhotos(page: Page, files: Upload[]) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Selecionar fotos", { exact: true }).first().click();
  await (await chooser).setFiles(files);
}

/** The card of `name` in the grid. */
export function card(page: Page, name: string) {
  return page.locator(`[data-testid="photo-card"][data-name="${name}"]`);
}
