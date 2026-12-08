import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DeleteIcon, WarningIcon } from "@/components/studio/icons.tsx";
import { JobFormPage } from "@/components/studio/job-parts.tsx";
import { getDb } from "@/lib/db/client.ts";
import { countPhotos, findDraftJob } from "@/lib/jobs.ts";
import { deleteJobWarning } from "@/lib/upload-rules.ts";
import { deleteJobAction, updateJobAction } from "../../../../job-actions.ts";
import { currentSession } from "../../../../request.ts";
import { ConfirmBox } from "../../confirm-box.tsx";
import { JobForm } from "../../job-form.tsx";

export const metadata: Metadata = { title: "Editar trabalho — Leafen" };
export const instant = false;

export default async function EditJobPage({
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
  const photos = await countPhotos(db, job.id);
  return (
    <JobFormPage title="Editar trabalho">
      <div data-dims>
        <JobForm
          action={updateJobAction.bind(null, job.id)}
          initial={{
            clientName: job.clientName,
            clientEmail: job.clientEmail,
            packageSize: String(job.packageSize),
          }}
          submitLabel="Salvar"
          cancelHref={`/dashboard/jobs/${job.id}`}
          footer={
            <button
              type="button"
              popoverTarget="delete-job"
              className="inline-flex items-center justify-center gap-2 rounded border border-error/30 bg-error-container/50 px-4 py-2 font-label text-error text-label-lg transition-colors duration-[120ms] ease-state-change hover:bg-error-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
            >
              <DeleteIcon className="size-[18px]" />
              <span>Apagar trabalho</span>
            </button>
          }
        />
        <ConfirmBox
          id="delete-job"
          icon={<WarningIcon className="size-5" />}
          title={`Apagar o trabalho de ${job.clientName}?`}
          text={deleteJobWarning(photos)}
          confirmLabel="Apagar trabalho"
          action={deleteJobAction.bind(null, job.id)}
        />
      </div>
    </JobFormPage>
  );
}
