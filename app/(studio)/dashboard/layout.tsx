import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { LeafenMark } from "@/components/studio/leafen-mark.tsx";
import { getBrand } from "@/lib/brand.ts";
import { getDb } from "@/lib/db/client.ts";
import { currentSession } from "../request.ts";
import { DashboardNav } from "./nav.tsx";

// Every dashboard page reads the session: nothing here is prerendered.
export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await currentSession();
  if (!session) redirect("/login");
  const brand = await getBrand(getDb(), session.photographerId);
  if (!brand) redirect("/login");
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-light-outline-variant border-b bg-light-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-2 px-6 py-3 sm:h-16 sm:flex-nowrap sm:py-0 lg:px-8">
          <Link
            href="/dashboard"
            aria-label="Leafen, painel"
            className="order-1 flex items-center gap-2.5 text-light-on-surface"
          >
            <LeafenMark
              pages="#F4EFEA"
              className="size-9 shrink-0 text-light-on-surface"
            />
            <span className="font-title text-title-lg text-light-on-surface">
              Leafen
            </span>
          </Link>
          <DashboardNav />
          <div
            data-testid="header-brand"
            className="order-2 ml-auto flex min-w-0 items-center gap-3 sm:order-3"
          >
            <span className="truncate font-label text-label-md text-light-on-surface">
              {brand.businessName}
            </span>
            {brand.logoVersion ? (
              <Image
                unoptimized
                src={`/api/photographers/${session.photographerId}/logo?v=${brand.logoVersion}`}
                alt={`Logo de ${brand.businessName}`}
                width={96}
                height={36}
                className="h-9 w-auto max-w-24 object-contain"
              />
            ) : null}
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
