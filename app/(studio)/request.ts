import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { getDb } from "@/lib/db/client.ts";
import {
  loadSession,
  SESSION_COOKIE,
  type SessionData,
  sealSession,
  sessionCookieOptions,
  sessionSecret,
} from "@/lib/session.ts";

/** The pair key's IP: Railway's edge sets `X-Real-IP`; past it, the last hop of `X-Forwarded-For`. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = h.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return forwarded || "unknown";
}

async function publicHost(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-host") ?? h.get("host");
}

export async function startSession(session: SessionData): Promise<void> {
  const jar = await cookies();
  jar.set(
    SESSION_COOKIE,
    await sealSession(session, sessionSecret()),
    sessionCookieOptions(await publicHost()),
  );
}

/** The session of this request, checked against the database; one query per render. */
export const currentSession = cache(
  async (): Promise<SessionData | undefined> => {
    // Unsealing reads the clock: this is request time, never a prerender.
    await connection();
    const seal = (await cookies()).get(SESSION_COOKIE)?.value;
    return loadSession(getDb(), seal, sessionSecret());
  },
);

export const FLASH_COOKIE = "leafen_flash";
export type Flash = "brand" | "password";

/** A success to show once after the 303; the banner deletes it as soon as it is on screen. */
export async function setFlash(kind: Flash): Promise<void> {
  (await cookies()).set(FLASH_COOKIE, `${kind}:${Date.now()}`, {
    path: "/dashboard",
    maxAge: 30,
    sameSite: "lax",
    secure: sessionCookieOptions(await publicHost()).secure,
  });
}

export async function readFlash(kind: Flash): Promise<string | undefined> {
  const value = (await cookies()).get(FLASH_COOKIE)?.value;
  return value?.startsWith(`${kind}:`) ? value : undefined;
}
