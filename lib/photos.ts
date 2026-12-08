import { and, count, eq } from "drizzle-orm";
import type { Db } from "./db/client.ts";
import { job, type PhotoStatus, photo } from "./db/schema.ts";
import { findDraftJob, type Job } from "./jobs.ts";
import {
  originalKey,
  previewKey,
  type Storage,
  StorageError,
} from "./storage.ts";
import {
  compareFileNames,
  fileNameIsValid,
  PHOTO_MAX_BYTES,
  PHOTOS_PER_JOB,
} from "./upload-rules.ts";
import { isUuid } from "./validation.ts";

/** What a route answers: the status and the JSON body. */
export type Reply = { status: number; body: Record<string, unknown> };

const NOT_FOUND: Reply = { status: 404, body: { error: "not_found" } };

type Registration = { fileName: string; byteSize: number; contentType: string };

function readRegistration(body: unknown): Registration | undefined {
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return undefined;
  const { fileName, byteSize, contentType } = body as Record<string, unknown>;
  if (
    typeof fileName !== "string" ||
    typeof contentType !== "string" ||
    typeof byteSize !== "number" ||
    !Number.isSafeInteger(byteSize)
  )
    return undefined;
  return { fileName, byteSize, contentType };
}

/**
 * Registers a file of a batch (AC 26 to AC 29, AD-040): with the job's row locked, the same name
 * and size as a `ready` or `failed` photo is skipped, as an `uploading` one gets that photo again,
 * the same name with another size is refused, and a new name is recorded while the job has fewer
 * than 1000 photos. Every photo that gets an answer of `201` gets an upload URL of 3600 s.
 */
export async function registerPhoto(
  db: Db,
  storage: Storage,
  photographerId: string,
  jobId: string,
  body: unknown,
): Promise<Reply> {
  if (!(await findDraftJob(db, photographerId, jobId))) return NOT_FOUND;
  const input = readRegistration(body);
  if (!input) return { status: 400, body: { error: "invalid_request" } };
  if (input.contentType !== "image/jpeg" && input.contentType !== "image/png")
    return { status: 422, body: { error: "unsupported_type" } };
  if (input.byteSize < 1 || input.byteSize > PHOTO_MAX_BYTES)
    return { status: 422, body: { error: "too_large" } };
  if (!fileNameIsValid(input.fileName))
    return { status: 422, body: { error: "invalid_name" } };

  const outcome = await db.transaction(
    async (tx): Promise<Reply | { photoId: string }> => {
      const [locked] = await tx
        .select({ id: job.id })
        .from(job)
        .where(
          and(
            eq(job.id, jobId),
            eq(job.photographerId, photographerId),
            eq(job.status, "draft"),
          ),
        )
        .for("update");
      if (!locked) return NOT_FOUND;
      const [same] = await tx
        .select({
          id: photo.id,
          byteSize: photo.byteSize,
          status: photo.status,
        })
        .from(photo)
        .where(and(eq(photo.jobId, jobId), eq(photo.fileName, input.fileName)));
      if (same) {
        if (same.byteSize !== input.byteSize)
          return { status: 409, body: { error: "name_taken" } };
        if (same.status !== "uploading")
          return { status: 200, body: { skipped: true } };
        return { photoId: same.id };
      }
      const [{ n }] = await tx
        .select({ n: count() })
        .from(photo)
        .where(eq(photo.jobId, jobId));
      if (n >= PHOTOS_PER_JOB)
        return { status: 422, body: { error: "too_many_photos" } };
      const [created] = await tx
        .insert(photo)
        .values({
          jobId,
          fileName: input.fileName,
          byteSize: input.byteSize,
        })
        .returning({ id: photo.id });
      return { photoId: created.id };
    },
  );
  if ("status" in outcome) return outcome;
  const uploadUrl = await storage.signUpload(
    originalKey(photographerId, jobId, outcome.photoId),
    input.contentType,
  );
  return { status: 201, body: { photoId: outcome.photoId, uploadUrl } };
}

export type PhotoRow = {
  id: string;
  fileName: string;
  byteSize: number;
  status: PhotoStatus;
};

/** Her job's photo, or undefined for any other id (AC 20). */
export async function findPhoto(
  db: Db,
  photographerId: string,
  jobId: string,
  photoId: string,
): Promise<{ job: Job; photo: PhotoRow } | undefined> {
  const found = await findDraftJob(db, photographerId, jobId);
  if (!found || !isUuid(photoId)) return undefined;
  const [row] = await db
    .select({
      id: photo.id,
      fileName: photo.fileName,
      byteSize: photo.byteSize,
      status: photo.status,
    })
    .from(photo)
    .where(and(eq(photo.id, photoId), eq(photo.jobId, jobId)));
  return row ? { job: found, photo: row } : undefined;
}

/** The job's photos in the grid's order: natural, case ignored (AC 35). */
export async function listPhotos(db: Db, jobId: string): Promise<PhotoRow[]> {
  const rows = await db
    .select({
      id: photo.id,
      fileName: photo.fileName,
      byteSize: photo.byteSize,
      status: photo.status,
    })
    .from(photo)
    .where(eq(photo.jobId, jobId));
  return rows.sort((a, b) => compareFileNames(a.fileName, b.fileName));
}

export type DeletePhotoResult =
  | { ok: true }
  | { ok: false; notFound: true }
  | { ok: false; storageFailed: true };

/** The original and the preview first, then the row; a refused object keeps the row (AC 33, AC 34). */
export async function deletePhoto(
  db: Db,
  storage: Storage,
  photographerId: string,
  jobId: string,
  photoId: string,
): Promise<DeletePhotoResult> {
  if (!(await findPhoto(db, photographerId, jobId, photoId)))
    return { ok: false, notFound: true };
  try {
    await storage.remove([
      originalKey(photographerId, jobId, photoId),
      previewKey(photographerId, jobId, photoId),
    ]);
  } catch (error) {
    if (error instanceof StorageError)
      return { ok: false, storageFailed: true };
    throw error;
  }
  await db
    .delete(photo)
    .where(and(eq(photo.id, photoId), eq(photo.jobId, jobId)));
  return { ok: true };
}
