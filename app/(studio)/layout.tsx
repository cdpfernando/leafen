import { Cormorant_Garamond, Inter } from "next/font/google";
import type { ReactNode } from "react";

// Downloaded at build time and served by the app itself: no font host at runtime (AC 46).
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-cormorant",
});
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
});

/** The Stitch theme of the F2 screens; the home keeps its own look. */
export default function StudioLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${cormorant.variable} ${inter.variable} min-h-dvh bg-light-surface font-body text-light-on-surface antialiased`}
    >
      {children}
    </div>
  );
}
