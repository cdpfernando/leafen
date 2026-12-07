import type { Metadata } from "next";
import { DashboardPage } from "@/components/studio/dashboard-page.tsx";
import { readFlash } from "../../request.ts";
import { PasswordForm } from "./password-form.tsx";

export const metadata: Metadata = { title: "Trocar senha — Leafen" };
export const instant = false;

export default async function PasswordPage() {
  const flash = await readFlash("password");
  return (
    <DashboardPage
      title="Trocar senha"
      lead="Ao salvar, as outras sessões abertas da sua conta são encerradas."
    >
      <PasswordForm key={flash ?? "form"} saved={Boolean(flash)} />
    </DashboardPage>
  );
}
