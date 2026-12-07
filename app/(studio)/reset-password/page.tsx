import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AuthHeading, AuthShell } from "@/components/studio/auth-shell.tsx";
import { hasInvites } from "@/lib/invites.ts";
import { ResetPasswordForm } from "./reset-form.tsx";

export const metadata: Metadata = { title: "Redefinir senha — Leafen" };
// INVITES is read on every request (door 6), never at build time.
export const instant = false;

export default async function ResetPasswordPage() {
  await connection();
  if (!hasInvites(process.env.INVITES)) notFound();
  return (
    <AuthShell photoOnMobile={false}>
      <AuthHeading title="Redefinir senha">
        Use o código de convite novo que você recebeu para definir outra senha.
      </AuthHeading>
      <ResetPasswordForm />
      <div className="flex items-center justify-start border-light-outline-variant border-t pt-4 lg:pt-6">
        <Link
          href="/login"
          className="font-label text-label-md text-light-primary hover:underline"
        >
          Voltar para entrar
        </Link>
      </div>
    </AuthShell>
  );
}
