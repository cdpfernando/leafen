import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading, AuthShell } from "@/components/studio/auth-shell.tsx";
import { LoginForm } from "./login-form.tsx";

export const metadata: Metadata = { title: "Entrar — Leafen" };

export default function LoginPage() {
  return (
    <AuthShell photoOnMobile>
      <AuthHeading title="Entrar no estúdio">
        <span className="lg:hidden">
          Acesse suas coleções e gerencie entregas em alta resolução.
        </span>
        <span className="hidden lg:inline">
          Acesse suas coleções, acompanhe seleções de clientes e gerencie
          entregas em alta resolução.
        </span>
      </AuthHeading>
      <LoginForm />
      <div className="flex items-center justify-between gap-4 border-light-outline-variant border-t pt-4 lg:pt-6">
        <span className="font-body text-body-sm text-light-on-surface-variant">
          <span className="lg:hidden">Novo por aqui?</span>
          <span className="hidden lg:inline">
            Ainda não publica suas galerias no Leafen?
          </span>
        </span>
        <Link
          href="/signup"
          className="shrink-0 font-label text-label-md text-light-primary hover:underline"
        >
          Criar conta de estúdio
        </Link>
      </div>
    </AuthShell>
  );
}
