"use client";

import { useActionState } from "react";
import { SubmitWide } from "@/components/studio/buttons.tsx";
import { PasswordField, TextField } from "@/components/studio/fields.tsx";
import { ErrorBanner } from "@/components/studio/messages.tsx";
import { type FormState, signUpAction } from "../actions.ts";

export function SignUpForm() {
  const [state, action, pending] = useActionState(
    signUpAction,
    {} as FormState,
  );
  return (
    <>
      {state.formError ? <ErrorBanner message={state.formError} /> : null}
      <form action={action} className="flex flex-col gap-4">
        <TextField
          label="Nome comercial"
          name="businessName"
          autoComplete="organization"
          placeholder="Como seus clientes conhecem o seu estúdio"
          defaultValue={state.values?.businessName}
          error={state.fieldErrors?.businessName}
        />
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
          label="Senha"
          name="password"
          autoComplete="new-password"
          placeholder="Digite sua senha"
          hint="Pelo menos 10 caracteres."
          error={state.fieldErrors?.password}
        />
        <SubmitWide label="Criar estúdio" pending={pending} />
      </form>
    </>
  );
}
