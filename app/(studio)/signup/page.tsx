import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AuthHeading, AuthShell } from "@/components/studio/auth-shell.tsx";
import { hasInvites } from "@/lib/invites.ts";
import { SignUpForm } from "./signup-form.tsx";

export const metadata: Metadata = { title: "Criar conta — Leafen" };
// INVITES is read on every request (door 6), never at build time.
export const instant = false;

export default async function SignUpPage() {
  await connection();
  if (!hasInvites(process.env.INVITES)) notFound();
  return (
    <AuthShell photoOnMobile={false}>
      <AuthHeading title="Criar conta de estúdio">
        Use o convite que você recebeu para abrir o seu estúdio no Leafen.
      </AuthHeading>
      <SignUpForm />
      <div className="flex items-center justify-between gap-4 border-light-outline-variant border-t pt-4 lg:pt-6">
        <span className="font-body text-body-sm text-light-on-surface-variant">
          Já tem conta?
        </span>
        <Link
          href="/login"
          className="shrink-0 font-label text-label-md text-light-primary hover:underline"
        >
          Entrar
        </Link>
      </div>
    </AuthShell>
  );
}
