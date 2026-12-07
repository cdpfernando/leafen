"use client";

import { useActionState } from "react";
import { SubmitCompact } from "@/components/studio/buttons.tsx";
import { PasswordField } from "@/components/studio/fields.tsx";
import { FlashBanner } from "@/components/studio/flash-banner.tsx";
import { ErrorBanner } from "@/components/studio/messages.tsx";
import { changePasswordAction, type FormState } from "../../actions.ts";

export function PasswordForm({ saved }: { saved: boolean }) {
  const [state, action, pending] = useActionState(
    changePasswordAction,
    {} as FormState,
  );
  return (
    <>
      {state.formError ? (
        <ErrorBanner message={state.formError} />
      ) : saved ? (
        <FlashBanner message="Senha alterada." />
      ) : null}
      <form
        action={action}
        className="flex flex-col gap-5 rounded-md border border-light-outline-variant bg-light-surface-container-low p-5 sm:p-8"
      >
        <PasswordField
          label="Senha atual"
          name="currentPassword"
          autoComplete="current-password"
          placeholder="Digite sua senha atual"
          tone="surface"
        />
        <PasswordField
          label="Nova senha"
          name="newPassword"
          autoComplete="new-password"
          placeholder="Digite sua nova senha"
          hint="Pelo menos 10 caracteres."
          error={state.fieldErrors?.newPassword}
          tone="surface"
        />
        <div className="mt-1 flex">
          <SubmitCompact label="Salvar nova senha" pending={pending} />
        </div>
      </form>
    </>
  );
}
