import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AddIcon,
  ChevronRightIcon,
  PhotoLibraryIcon,
} from "@/components/studio/icons.tsx";
import { DraftBadge, primaryButton } from "@/components/studio/job-parts.tsx";
import { getDb } from "@/lib/db/client.ts";
import { listJobs } from "@/lib/jobs.ts";
import { formatJobDate, packageLine, photoCount } from "@/lib/upload-rules.ts";
import { currentSession } from "../request.ts";

export const metadata: Metadata = { title: "Trabalhos — Leafen" };
export const instant = false;

function CreateJob({ offset }: { offset: string }) {
  return (
    <Link href="/dashboard/jobs/new" className={`${primaryButton} ${offset}`}>
      <AddIcon className="size-[18px]" />
      <span>Criar trabalho</span>
    </Link>
  );
}

/** The dashboard opens on her jobs, newest first (AC 9, AC 10, AC 22). */
export default async function JobsPage() {
  const session = await currentSession();
  if (!session) redirect("/login");
  const jobs = await listJobs(getDb(), session.photographerId);
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-6 py-10 lg:px-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <h1 className="text-balance font-headline text-headline-lg-mobile text-light-on-surface md:text-headline-lg">
          Trabalhos
        </h1>
        <CreateJob offset="self-start sm:self-auto" />
      </section>

      {jobs.length === 0 ? (
        <section
          aria-label="Nenhum trabalho ainda"
          className="flex flex-col items-center gap-4 rounded-md border border-light-outline-variant border-dashed bg-light-surface-container-low p-12 text-center"
        >
          <div className="flex size-12 items-center justify-center rounded-full bg-light-surface-container text-light-on-surface-variant">
            <PhotoLibraryIcon className="size-6" />
          </div>
          <div className="flex max-w-md flex-col gap-1.5">
            <h2 className="font-title text-title-lg text-light-on-surface">
              Nenhum trabalho ainda
            </h2>
            <p className="text-pretty font-body text-body-md text-light-on-surface-variant">
              Crie o primeiro trabalho para organizar as fotografias e enviar a
              galeria ao seu cliente.
            </p>
          </div>
          <CreateJob offset="mt-1" />
        </section>
      ) : (
        <section
          aria-label="Lista de trabalhos"
          className="divide-y divide-light-outline-variant overflow-hidden rounded-md border border-light-outline-variant bg-light-surface-container-low"
        >
          {jobs.map((job) => (
            <Link
              key={job.id}
              href={`/dashboard/jobs/${job.id}`}
              data-testid="job-row"
              className="flex flex-col justify-between gap-4 px-6 py-4 transition-colors duration-[120ms] hover:bg-light-surface-container/60 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                <span className="break-words font-body text-light-on-surface text-title-md">
                  {job.clientName}
                </span>
                <DraftBadge />
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-light-on-surface-variant">
                <span className="font-body text-body-md tabular-nums">
                  {packageLine(job.packageSize)}
                </span>
                <span className="font-body text-body-md tabular-nums">
                  {photoCount(job.photoCount)}
                </span>
                <span className="font-body text-body-md tabular-nums">
                  {formatJobDate(job.createdAt)}
                </span>
                <ChevronRightIcon className="size-[18px] text-light-on-surface-variant" />
              </div>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
