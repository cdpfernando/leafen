"use client";

import Link from "next/link";
import { type ReactNode, useActionState } from "react";
import { TextField } from "@/components/studio/fields.tsx";
import { secondaryButton } from "@/components/studio/job-parts.tsx";
import type { JobFormState } from "../../job-actions.ts";

type Values = { clientName: string; clientEmail: string; packageSize: string };

/** The three fields of a job, for "Novo trabalho" and "Editar trabalho" (AC 11 to AC 16). */
export function JobForm({
  action,
  initial,
  submitLabel,
  cancelHref,
  footer,
}: {
  action: (state: JobFormState, formData: FormData) => Promise<JobFormState>;
  initial: Values;
  submitLabel: string;
  cancelHref: string;
  /** Below a line, inside the card: "Apagar trabalho" on the edit page. */
  footer?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(
    action,
    {} as JobFormState,
  );
  const values = state.values ?? initial;
  const errors = state.fieldErrors ?? {};
  return (
    <div className="flex flex-col gap-5 rounded-md border border-light-outline-variant bg-light-surface-container-low p-5 sm:p-8">
      <form
        action={formAction}
        // The server says what is wrong with each field (AC 13, AC 14), not the browser's bubble.
        noValidate
        // A refusal gives back what she typed: the fields remount with it.
        key={JSON.stringify(state)}
        className="flex flex-col gap-5"
      >
        <TextField
          label="Nome do cliente"
          name="clientName"
          autoComplete="off"
          placeholder="Ex.: Clara Mendes"
          defaultValue={values.clientName}
          error={errors.clientName}
          tone="surface"
        />
        <TextField
          label="E-mail do cliente"
          name="clientEmail"
          type="email"
          inputMode="email"
          autoComplete="off"
          placeholder="cliente@email.com.br"
          defaultValue={values.clientEmail}
          error={errors.clientEmail}
          tone="surface"
        />
        <TextField
          label="Tamanho do pacote (fotos incluídas)"
          name="packageSize"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Ex.: 30"
          defaultValue={values.packageSize}
          error={errors.packageSize}
          tone="surface"
        />
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center justify-center gap-2 rounded bg-light-primary px-6 py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-[120ms] ease-state-change hover:bg-terracota focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface-container-low disabled:opacity-80"
          >
            {submitLabel}
          </button>
          <Link href={cancelHref} className={secondaryButton}>
            Cancelar
          </Link>
        </div>
      </form>
      {footer ? (
        <div className="mt-2 flex items-center justify-start border-light-outline-variant border-t pt-6">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
