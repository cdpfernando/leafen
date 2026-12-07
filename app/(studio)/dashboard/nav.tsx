"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const item =
  "rounded px-3.5 py-1.5 font-label text-label-lg transition-colors duration-[120ms]";
const current = `${item} bg-light-surface-container text-light-on-surface`;
const other = `${item} text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface`;

export function DashboardNav() {
  const path = usePathname();
  const link = (href: string, label: string) => (
    <Link
      href={href}
      aria-current={path === href ? "page" : undefined}
      className={path === href ? current : other}
    >
      {label}
    </Link>
  );
  return (
    <nav
      aria-label="Navegação principal"
      className="order-3 flex w-full items-center gap-1 sm:order-2 sm:w-auto"
    >
      {link("/dashboard/brand", "Marca")}
      {link("/dashboard/password", "Senha")}
      <form action="/logout" method="post">
        <button type="submit" className={other}>
          Sair
        </button>
      </form>
    </nav>
  );
}
