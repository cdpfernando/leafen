import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowBackIcon } from "./icons.tsx";

/** "Voltar para trabalhos", above every page of a job. */
export function BackToJobs() {
  return (
    <div>
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-light-on-surface-variant transition-colors duration-[120ms] hover:text-light-primary"
      >
        <ArrowBackIcon className="size-[18px]" />
        <span className="font-label text-label-md">Voltar para trabalhos</span>
      </Link>
    </div>
  );
}

/** The status chip; F3 only creates `draft`. */
export function DraftBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-light-surface-container px-2.5 py-0.5 font-label text-label-sm text-light-on-surface">
      Rascunho
    </span>
  );
}

/** The narrow column of "Novo trabalho" and "Editar trabalho". */
export function JobFormPage({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-12 lg:px-8">
      <div className="mx-auto flex max-w-lg flex-col gap-6">
        <BackToJobs />
        <header className="flex flex-col gap-2">
          <h1 className="text-balance font-headline text-headline-lg-mobile text-light-on-surface md:text-headline-lg">
            {title}
          </h1>
        </header>
        {children}
      </div>
    </main>
  );
}

export const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded border border-light-outline-variant bg-light-surface px-5 py-2.5 font-label text-label-lg text-light-on-surface transition-colors duration-[120ms] ease-state-change hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary";

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded bg-light-primary px-5 py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-[120ms] ease-state-change hover:bg-terracota focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface";
