import type { ReactNode } from "react";
import { LeafenMark } from "./leafen-mark.tsx";

/**
 * The Login screens of the Stitch captures: the dark editorial panel with the photo beside the
 * form at 1280 px; one column at 360 px, the panel shrunk to a band above the form.
 */
export function AuthShell({
  children,
  photoOnMobile,
}: {
  children: ReactNode;
  /** Only the Login draws the photo at 360 px; sign-up and reset show the band without it. */
  photoOnMobile: boolean;
}) {
  return (
    <main className="flex min-h-dvh flex-col lg:grid lg:grid-cols-12">
      <section className="relative flex min-h-[240px] flex-col justify-between overflow-hidden bg-barro-escuro p-6 text-dark-on-surface lg:col-span-6 lg:min-h-0 lg:p-12">
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-[url(/login-hero.jpg)] bg-cover bg-center opacity-50 lg:block lg:opacity-55 ${photoOnMobile ? "" : "hidden"}`}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-barro-escuro via-barro-escuro/55 to-barro-escuro/75 lg:via-barro-escuro/45 lg:to-barro-escuro/70"
        />

        <header className="relative z-10 flex items-center gap-2.5 lg:gap-3">
          <LeafenMark
            pages="#1C1917"
            className="size-8 shrink-0 text-dark-on-surface lg:size-10"
          />
          <div className="flex flex-col">
            <span className="font-title text-title-lg text-dark-on-surface lg:tracking-tight">
              Leafen
            </span>
            <span className="font-label text-label-sm text-dark-on-surface-variant">
              <span className="lg:hidden">Gestão e entrega de galerias</span>
              <span className="hidden lg:inline">
                Gestão e entrega de galerias fotográficas
              </span>
            </span>
          </div>
        </header>

        <div className="relative z-10 flex max-w-lg flex-col gap-5 pt-8 lg:pt-0">
          <p className="text-balance font-display text-display-lg-mobile text-dark-on-surface lg:text-display-lg">
            A experiência de entrega que o seu ensaio merece.
          </p>
          <p className="hidden text-pretty font-body text-body-md text-dark-on-surface-variant lg:block">
            Uma moldura silenciosa, fiel às cores e pensada para que cada
            fotografia chegue ao seu cliente como uma obra em papel de algodão.
          </p>
        </div>
      </section>

      <section className="flex flex-1 flex-col justify-between gap-6 bg-light-surface px-6 py-7 sm:px-12 lg:col-span-6 lg:gap-0 lg:px-20 lg:py-12">
        <div aria-hidden="true" className="hidden lg:block" />
        <div className="mx-auto flex w-full max-w-md flex-col gap-6 lg:my-auto lg:gap-7 lg:py-8">
          {children}
        </div>
        <footer className="flex items-center pt-2 text-light-on-surface-variant lg:pt-4">
          <span className="font-body text-body-sm">© 2026 Leafen</span>
        </footer>
      </section>
    </main>
  );
}

export function AuthHeading({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-1.5 lg:gap-2">
      <h1 className="text-balance font-headline text-headline-lg-mobile text-light-on-surface lg:text-headline-lg">
        {title}
      </h1>
      <p className="text-pretty font-body text-body-md text-light-on-surface-variant">
        {children}
      </p>
    </header>
  );
}
