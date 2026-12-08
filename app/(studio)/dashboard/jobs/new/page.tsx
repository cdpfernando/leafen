import type { Metadata } from "next";
import { JobFormPage } from "@/components/studio/job-parts.tsx";
import { createJobAction } from "../../../job-actions.ts";
import { JobForm } from "../job-form.tsx";

export const metadata: Metadata = { title: "Novo trabalho — Leafen" };
export const instant = false;

export default function NewJobPage() {
  return (
    <JobFormPage title="Novo trabalho">
      <JobForm
        action={createJobAction}
        initial={{ clientName: "", clientEmail: "", packageSize: "" }}
        submitLabel="Criar trabalho"
        cancelHref="/dashboard"
      />
    </JobFormPage>
  );
}
