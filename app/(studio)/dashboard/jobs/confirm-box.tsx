"use client";

import { type ReactNode, useActionState } from "react";
import { ErrorIcon } from "@/components/studio/icons.tsx";
import type { DeleteState } from "../../job-actions.ts";

/**
 * A delete confirmation of `job-confirm-desktop` (AC 17, AC 19, AC 33, AC 34): a popover opened by a
 * button with `popoverTarget={id}`, the refusal above the box, and the region marked `data-dims`
 * that holds it (the grid, or the edit card) dimmed as in the capture. It works as plain HTML too:
 * the form posts to the Server Action and gets its 303.
 */
export function ConfirmBox({
  id,
  icon,
  title,
  text,
  confirmLabel,
  action,
  fields,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  text: string;
  confirmLabel: string;
  action: (state: DeleteState, formData: FormData) => Promise<DeleteState>;
  fields?: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState(
    action,
    {} as DeleteState,
  );
  return (
    <div
      id={id}
      popover="auto"
      role="dialog"
      aria-labelledby={`${id}-title`}
      className="m-auto w-[calc(100%-2rem)] max-w-[436px] bg-transparent p-0 backdrop:bg-transparent"
    >
      <div className="flex flex-col gap-5">
        {state.error ? (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-md border border-error/30 bg-error-container px-4 py-3 text-on-error-container shadow-sm"
          >
            <ErrorIcon className="size-[18px] shrink-0" />
            <span className="font-body text-body-md">{state.error}</span>
          </div>
        ) : null}
        <section className="flex flex-col gap-5 rounded-lg border border-light-outline-variant bg-light-surface p-6 shadow-xl">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-error-container text-error">
              {icon}
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <h2
                id={`${id}-title`}
                className="break-words font-title text-light-on-surface text-title-lg"
              >
                {title}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {text}
              </p>
            </div>
          </div>
          <form
            action={formAction}
            className="flex flex-wrap items-center justify-end gap-3 border-light-outline-variant/60 border-t pt-2"
          >
            {Object.entries(fields ?? {}).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <button
              type="button"
              popoverTarget={id}
              popoverTargetAction="hide"
              className="inline-flex items-center justify-center gap-2 rounded border border-light-outline-variant bg-light-surface-container-low px-4 py-2 font-label text-label-lg text-light-on-surface transition-colors duration-[120ms] hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center justify-center gap-2 rounded bg-error px-5 py-2 font-label text-label-lg text-on-error transition-opacity duration-[120ms] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error disabled:opacity-80"
            >
              {confirmLabel}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
