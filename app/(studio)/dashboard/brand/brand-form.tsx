"use client";

import Image from "next/image";
import { type FormEvent, useActionState, useEffect, useState } from "react";
import { SubmitCompact } from "@/components/studio/buttons.tsx";
import { TextField } from "@/components/studio/fields.tsx";
import { ImageIcon } from "@/components/studio/icons.tsx";
import { FieldError } from "@/components/studio/messages.tsx";
import { type FormState, saveBrandAction } from "../../actions.ts";

const LOGO_MESSAGE = "Envie um PNG de até 2 MB.";
// What the Server Action can receive (`bodySizeLimit` 3 MB) minus room for the multipart overhead.
const LARGEST_SENDABLE = 3 * 1024 * 1024 - 64 * 1024;

export function BrandForm({
  businessName,
  logoUrl,
}: {
  businessName: string;
  logoUrl: string | undefined;
}) {
  const [state, action, pending] = useActionState(
    saveBrandAction,
    {} as FormState,
  );
  const [chosen, setChosen] = useState<string>();
  const [tooLarge, setTooLarge] = useState(false);
  const logoError = tooLarge ? LOGO_MESSAGE : state.fieldErrors?.logo;

  // React empties the file field when the action returns: the name shown goes with it.
  useEffect(() => {
    if (state) setChosen(undefined);
  }, [state]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const file = new FormData(event.currentTarget).get("logo");
    if (file instanceof File && file.size > LARGEST_SENDABLE) {
      event.preventDefault();
      setTooLarge(true);
    }
  }

  const chooser = (
    <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded border border-light-outline-variant bg-light-surface-container-low px-4 py-2 font-label text-label-lg text-light-on-surface transition-colors duration-[120ms] ease-state-change focus-within:ring-2 focus-within:ring-light-primary hover:bg-light-surface-container">
      <input
        type="file"
        name="logo"
        accept="image/png"
        className="sr-only"
        aria-invalid={logoError ? true : undefined}
        onChange={(event) => {
          setTooLarge(false);
          setChosen(event.currentTarget.files?.[0]?.name);
        }}
      />
      <span>{logoUrl ? "Trocar logo" : "Escolher arquivo"}</span>
    </label>
  );
  const hint = chosen ? (
    <span className="break-all font-body text-body-sm text-light-on-surface">
      {chosen}
    </span>
  ) : (
    <span className="font-body text-body-sm text-light-on-surface-variant">
      PNG de até 2 MB.
    </span>
  );

  return (
    <form
      action={action}
      onSubmit={onSubmit}
      className="flex flex-col gap-6 rounded-md border border-light-outline-variant bg-light-surface-container-low p-5 sm:p-8"
    >
      <TextField
        label="Nome comercial"
        name="businessName"
        autoComplete="organization"
        placeholder="Como seus clientes conhecem o seu estúdio"
        defaultValue={state.values?.businessName ?? businessName}
        error={state.fieldErrors?.businessName}
        tone="surface"
      />

      <div className="flex flex-col gap-1.5">
        <span className="font-label text-label-md text-light-on-surface">
          Logo
        </span>
        {logoUrl ? (
          <div className="flex flex-col items-center gap-5 rounded border border-light-outline-variant bg-light-surface p-5 sm:flex-row">
            <div className="flex size-24 shrink-0 items-center justify-center rounded border border-light-outline-variant bg-papel-algodao">
              <Image
                unoptimized
                src={logoUrl}
                alt="Prévia do logo"
                width={96}
                height={96}
                className="size-24 object-contain"
              />
            </div>
            <div className="flex flex-col items-center gap-2.5 sm:items-start">
              {chooser}
              {hint}
            </div>
          </div>
        ) : (
          <div
            className={`flex flex-col items-center gap-3 rounded border border-dashed bg-light-surface p-6 text-center ${logoError ? "border-error" : "border-light-outline-variant"}`}
          >
            <div className="flex size-11 items-center justify-center rounded-full bg-light-surface-container text-light-on-surface-variant">
              <ImageIcon className="size-[22px]" />
            </div>
            <span className="font-body text-body-md text-light-on-surface-variant">
              Nenhum logo enviado
            </span>
            {chooser}
            {hint}
          </div>
        )}
        {logoError ? <FieldError id="logo-error" message={logoError} /> : null}
      </div>

      <SubmitCompact label="Salvar marca" pending={pending} />
    </form>
  );
}
