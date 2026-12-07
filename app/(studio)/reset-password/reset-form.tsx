"use client";

import { useActionState } from "react";
import { SubmitWide } from "@/components/studio/buttons.tsx";
import { PasswordField, TextField } from "@/components/studio/fields.tsx";
import { ErrorBanner } from "@/components/studio/messages.tsx";
import { type FormState, resetPasswordAction } from "../actions.ts";

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(
    resetPasswordAction,
    {} as FormState,
  );
  return (
    <>
      {state.formError ? <ErrorBanner message={state.formError} /> : null}
      <form action={action} className="flex flex-col gap-4">
        <TextField
          label="E-mail profissional"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="estudio@seunome.com.br"
          defaultValue={state.values?.email}
        />
        <TextField
          label="Código de convite"
          name="code"
          autoComplete="off"
          placeholder="Ex.: K7P2QX9MWT4R"
          defaultValue={state.values?.code}
        />
        <PasswordField
          label="Nova senha"
          name="password"
          autoComplete="new-password"
          placeholder="Digite sua nova senha"
          hint="Pelo menos 10 caracteres."
          error={state.fieldErrors?.password}
        />
        <SubmitWide label="Redefinir senha" pending={pending} />
      </form>
    </>
  );
}
