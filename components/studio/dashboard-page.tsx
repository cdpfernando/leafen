import type { ReactNode } from "react";

/** The body of a dashboard page: the title, its line, then the content. */
export function DashboardPage({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-12 lg:px-8">
      <div className="mx-auto flex max-w-lg flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1 className="text-balance font-headline text-headline-lg-mobile text-light-on-surface md:text-headline-lg">
            {title}
          </h1>
          <p className="text-pretty font-body text-body-md text-light-on-surface-variant">
            {lead}
          </p>
        </header>
        {children}
      </div>
    </main>
  );
}
