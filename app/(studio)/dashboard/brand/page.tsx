import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DashboardPage } from "@/components/studio/dashboard-page.tsx";
import { FlashBanner } from "@/components/studio/flash-banner.tsx";
import { getBrand } from "@/lib/brand.ts";
import { getDb } from "@/lib/db/client.ts";
import { MESSAGES } from "@/lib/messages.ts";
import { currentSession, readFlash } from "../../request.ts";
import { BrandForm } from "./brand-form.tsx";

export const metadata: Metadata = { title: "Marca — Leafen" };
export const instant = false;

export default async function BrandPage() {
  const session = await currentSession();
  if (!session) redirect("/login");
  const brand = await getBrand(getDb(), session.photographerId);
  if (!brand) redirect("/login");
  const flash = await readFlash("brand");
  const logoUrl = brand.logoVersion
    ? `/api/photographers/${session.photographerId}/logo?v=${brand.logoVersion}`
    : undefined;
  return (
    <DashboardPage
      title="Marca"
      lead="O nome comercial e o logo aparecem para os seus clientes nas galerias."
    >
      {flash ? <FlashBanner message={MESSAGES.brandSaved} /> : null}
      <BrandForm
        key={`${brand.businessName}|${brand.logoVersion ?? ""}|${flash ?? ""}`}
        businessName={brand.businessName}
        logoUrl={logoUrl}
      />
    </DashboardPage>
  );
}
