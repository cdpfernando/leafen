"use server";

import { notFound, redirect } from "next/navigation";
import { getDb } from "@/lib/db/client.ts";
import {
  createJob,
  deleteJob,
  type JobFieldErrors,
  updateJob,
} from "@/lib/jobs.ts";
import { deletePhoto } from "@/lib/photos.ts";
import { getStorage } from "@/lib/storage.ts";
import { DELETE_FAILED } from "@/lib/upload-rules.ts";
import { currentSession } from "./request.ts";

export type JobFormState = {
  fieldErrors?: JobFieldErrors;
  /** What she typed, given back after a refusal. */
  values?: { clientName: string; clientEmail: string; packageSize: string };
};

export type DeleteState = { error?: string };

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function jobInput(formData: FormData) {
  return {
    clientName: text(formData, "clientName"),
    clientEmail: text(formData, "clientEmail"),
    packageSize: text(formData, "packageSize"),
  };
}

async function photographerId(): Promise<string> {
  const session = await currentSession();
  if (!session) redirect("/login");
  return session.photographerId;
}

export async function createJobAction(
  _previous: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const owner = await photographerId();
  const values = jobInput(formData);
  const result = await createJob(getDb(), owner, values);
  if (!result.ok) return { fieldErrors: result.fieldErrors, values };
  redirect(`/dashboard/jobs/${result.id}`);
}

export async function updateJobAction(
  jobId: string,
  _previous: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const owner = await photographerId();
  const values = jobInput(formData);
  const result = await updateJob(getDb(), owner, jobId, values);
  if (!result.ok) {
    if ("notFound" in result) notFound();
    return { fieldErrors: result.fieldErrors, values };
  }
  redirect(`/dashboard/jobs/${jobId}`);
}

export async function deleteJobAction(
  jobId: string,
  _previous: DeleteState,
  _formData: FormData,
): Promise<DeleteState> {
  const owner = await photographerId();
  const result = await deleteJob(getDb(), getStorage(), owner, jobId);
  if (!result.ok) {
    if ("notFound" in result) notFound();
    return { error: DELETE_FAILED };
  }
  redirect("/dashboard");
}

export async function deletePhotoAction(
  jobId: string,
  _previous: DeleteState,
  formData: FormData,
): Promise<DeleteState> {
  const owner = await photographerId();
  const result = await deletePhoto(
    getDb(),
    getStorage(),
    owner,
    jobId,
    text(formData, "photoId"),
  );
  if (!result.ok) {
    if ("notFound" in result) notFound();
    return { error: DELETE_FAILED };
  }
  redirect(`/dashboard/jobs/${jobId}`);
}
