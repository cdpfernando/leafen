"use client";

import { useEffect } from "react";
import { SuccessBanner } from "./messages.tsx";

/** The success after a save, shown once: the cookie that carried it is dropped when it shows. */
export function FlashBanner({ message }: { message: string }) {
  useEffect(() => {
    // biome-ignore lint/suspicious/noDocumentCookie: the flash cookie is not HttpOnly on purpose
    document.cookie = "leafen_flash=; Max-Age=0; Path=/dashboard";
  }, []);
  return <SuccessBanner message={message} />;
}
