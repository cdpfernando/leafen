import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/lib/db/client.ts";
import { findDraftJob } from "@/lib/jobs.ts";
import { listPhotos } from "@/lib/photos.ts";
import { getStorage, previewKey } from "@/lib/storage.ts";
import { deletePhotoAction } from "../../../job-actions.ts";
import { currentSession } from "../../../request.ts";
import { type GridPhoto, JobWorkspace } from "./job-workspace.tsx";

export const metadata: Metadata = { title: "Trabalho — Leafen" };
export const instant = false;

export default async function JobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await currentSession();
  if (!session) redirect("/login");
  const db = getDb();
  const job = await findDraftJob(db, session.photographerId, id);
  if (!job) notFound();
  const storage = getStorage();
  // A read URL of an hour for each ready preview; never one for an original (AC 45).
  const photos: GridPhoto[] = await Promise.all(
    (await listPhotos(db, job.id)).map(async (photo) => ({
      id: photo.id,
      fileName: photo.fileName,
      byteSize: photo.byteSize,
      status: photo.status,
      previewUrl:
        photo.status === "ready"
          ? await storage.signRead(
              previewKey(session.photographerId, job.id, photo.id),
            )
          : undefined,
    })),
  );
  return (
    <JobWorkspace
      jobId={job.id}
      clientName={job.clientName}
      packageSize={job.packageSize}
      photos={photos}
      deletePhoto={deletePhotoAction.bind(null, job.id)}
    />
  );
}
