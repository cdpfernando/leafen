"use client";

import Link from "next/link";
import { useActionState } from "react";
import { SubmitWide } from "@/components/studio/buttons.tsx";
import { PasswordField, TextField } from "@/components/studio/fields.tsx";
import { ErrorBanner } from "@/components/studio/messages.tsx";
import { type FormState, logInAction } from "../actions.ts";

export function LoginForm() {
  const [state, action, pending] = useActionState(logInAction, {} as FormState);
  return (
    <>
      {state.formError ? <ErrorBanner message={state.formError} /> : null}
      <form action={action} className="flex flex-col gap-4 lg:gap-5">
        <TextField
          label="E-mail profissional"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="estudio@seunome.com.br"
          defaultValue={state.values?.email}
        />
        <PasswordField
          label="Senha"
          name="password"
          autoComplete="current-password"
          placeholder="Digite sua senha"
          aside={
            <Link
              href="/reset-password"
              className="font-label text-label-md text-light-primary hover:underline"
            >
              Esqueci minha senha
            </Link>
          }
        />
        <SubmitWide label="Acessar estúdio" pending={pending} />
      </form>
    </>
  );
}
