import { and, count, desc, eq } from "drizzle-orm";
import type { Db } from "./db/client.ts";
import { job, photo } from "./db/schema.ts";
import { jobPrefix, type Storage, StorageError } from "./storage.ts";
import { isUuid } from "./validation.ts";

export const CLIENT_NAME_MAX = 80;
export const EMAIL_MAX = 254;
export const PACKAGE_MIN = 1;
export const PACKAGE_MAX = 1000;

// Texto de tela da F3: as recusas dos campos do trabalho.
export const JOB_MESSAGES = {
  clientName: "Informe o nome do cliente, com até 80 caracteres.",
  clientEmail: "Informe um e-mail válido.",
  packageSize: "Informe um número de 1 a 1000.",
} as const;

export type JobInput = {
  clientName: string;
  clientEmail: string;
  packageSize: string;
};
export type JobFieldErrors = Partial<Record<keyof JobInput, string>>;
export type JobValues = {
  clientName: string;
  clientEmail: string;
  packageSize: number;
};

/** After trimming: up to 254 characters, no space, one `@` with something before it, and a domain of non-empty parts around at least one dot. */
export function isValidEmail(email: string): boolean {
  if (email.length > EMAIL_MAX || /\s/.test(email)) return false;
  const parts = email.split("@");
  if (parts.length !== 2 || parts[0] === "") return false;
  const labels = parts[1].split(".");
  return labels.length >= 2 && labels.every((label) => label !== "");
}

/** The fields as typed, checked all at once (AC 13, AC 14). */
export function readJobInput(
  input: JobInput,
):
  | { ok: true; values: JobValues }
  | { ok: false; fieldErrors: JobFieldErrors } {
  const fieldErrors: JobFieldErrors = {};
  const clientName = input.clientName.trim();
  const nameLength = [...clientName].length;
  if (nameLength < 1 || nameLength > CLIENT_NAME_MAX)
    fieldErrors.clientName = JOB_MESSAGES.clientName;
  const clientEmail = input.clientEmail.trim().toLowerCase();
  if (!isValidEmail(clientEmail))
    fieldErrors.clientEmail = JOB_MESSAGES.clientEmail;
  const packageText = input.packageSize.trim();
  const packageSize = /^\d+$/.test(packageText) ? Number(packageText) : NaN;
  if (
    !Number.isInteger(packageSize) ||
    packageSize < PACKAGE_MIN ||
    packageSize > PACKAGE_MAX
  )
    fieldErrors.packageSize = JOB_MESSAGES.packageSize;
  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };
  return { ok: true, values: { clientName, clientEmail, packageSize } };
}

export type SaveJobResult =
  | { ok: true; id: string }
  | { ok: false; fieldErrors: JobFieldErrors };

export async function createJob(
  db: Db,
  photographerId: string,
  input: JobInput,
): Promise<SaveJobResult> {
  const read = readJobInput(input);
  if (!read.ok) return read;
  const [row] = await db
    .insert(job)
    .values({ photographerId, ...read.values })
    .returning({ id: job.id });
  return { ok: true, id: row.id };
}

export type Job = {
  id: string;
  photographerId: string;
  clientName: string;
  clientEmail: string;
  packageSize: number;
  createdAt: Date;
};

/**
 * Her job in `draft`, or undefined: another photographer's, one that does not exist, an id that is
 * not a uuid and a job past `draft` all read the same (AC 20).
 */
export async function findDraftJob(
  db: Db,
  photographerId: string,
  jobId: string,
): Promise<Job | undefined> {
  if (!isUuid(jobId)) return undefined;
  const [row] = await db
    .select({
      id: job.id,
      photographerId: job.photographerId,
      clientName: job.clientName,
      clientEmail: job.clientEmail,
      packageSize: job.packageSize,
      createdAt: job.createdAt,
    })
    .from(job)
    .where(
      and(
        eq(job.id, jobId),
        eq(job.photographerId, photographerId),
        eq(job.status, "draft"),
      ),
    );
  return row;
}

export type UpdateJobResult =
  | { ok: true }
  | { ok: false; fieldErrors: JobFieldErrors }
  | { ok: false; notFound: true };

export async function updateJob(
  db: Db,
  photographerId: string,
  jobId: string,
  input: JobInput,
): Promise<UpdateJobResult> {
  if (!(await findDraftJob(db, photographerId, jobId)))
    return { ok: false, notFound: true };
  const read = readJobInput(input);
  if (!read.ok) return read;
  await db
    .update(job)
    .set(read.values)
    .where(
      and(
        eq(job.id, jobId),
        eq(job.photographerId, photographerId),
        eq(job.status, "draft"),
      ),
    );
  return { ok: true };
}

export type JobRow = Job & { status: string; photoCount: number };

/** Every job of hers, newest first, with her job's photos counted in any status (AC 10). */
export async function listJobs(
  db: Db,
  photographerId: string,
): Promise<JobRow[]> {
  return db
    .select({
      id: job.id,
      photographerId: job.photographerId,
      clientName: job.clientName,
      clientEmail: job.clientEmail,
      packageSize: job.packageSize,
      createdAt: job.createdAt,
      status: job.status,
      photoCount: count(photo.id),
    })
    .from(job)
    .leftJoin(photo, eq(photo.jobId, job.id))
    .where(eq(job.photographerId, photographerId))
    .groupBy(job.id)
    .orderBy(desc(job.createdAt), desc(job.id));
}

export async function countPhotos(db: Db, jobId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(photo)
    .where(eq(photo.jobId, jobId));
  return row?.n ?? 0;
}

export type DeleteJobResult =
  | { ok: true }
  | { ok: false; notFound: true }
  | { ok: false; storageFailed: true };

/**
 * Every object under the job's prefix first, then the job and, by cascade, its photos; when the
 * storage refuses one, no row is touched and the next try starts over (AC 18, AC 19).
 */
export async function deleteJob(
  db: Db,
  storage: Storage,
  photographerId: string,
  jobId: string,
): Promise<DeleteJobResult> {
  if (!(await findDraftJob(db, photographerId, jobId)))
    return { ok: false, notFound: true };
  try {
    await storage.removePrefix(jobPrefix(photographerId, jobId));
  } catch (error) {
    if (error instanceof StorageError)
      return { ok: false, storageFailed: true };
    throw error;
  }
  await db
    .delete(job)
    .where(and(eq(job.id, jobId), eq(job.photographerId, photographerId)));
  return { ok: true };
}
