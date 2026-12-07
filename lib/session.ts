import { and, eq } from "drizzle-orm";
import { sealData, unsealData } from "iron-session";
import type { Db } from "./db/client.ts";
import { photographer } from "./db/schema.ts";
import { sessionSecretProblem } from "./session-secret.ts";

export { sessionSecretProblem };

export const SESSION_COOKIE = "leafen_session";
/** 30 days, renewed on every logged-in request (door 5). */
export const SESSION_MAX_AGE = 2_592_000;

export type SessionData = { photographerId: string; sessionVersion: number };

export function sessionSecret(): string {
  const value = process.env.SESSION_SECRET;
  const problem = sessionSecretProblem(value);
  if (problem) throw new Error(problem);
  return value as string;
}

export function sealSession(
  data: SessionData,
  secret: string,
): Promise<string> {
  return sealData(
    {
      photographerId: data.photographerId,
      sessionVersion: data.sessionVersion,
    },
    { password: secret, ttl: SESSION_MAX_AGE },
  );
}

export async function unsealSession(
  seal: string,
  secret: string,
): Promise<SessionData | undefined> {
  const data = await unsealData<Partial<SessionData>>(seal, {
    password: secret,
    ttl: SESSION_MAX_AGE,
  });
  if (
    typeof data.photographerId !== "string" ||
    typeof data.sessionVersion !== "number"
  ) {
    return undefined;
  }
  return {
    photographerId: data.photographerId,
    sessionVersion: data.sessionVersion,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/**
 * The session a cookie grants: it must unseal, and its version must still be the account's.
 * A password change or reset bumps `session_version`, so every older cookie stops here.
 */
export async function loadSession(
  db: Db,
  seal: string | undefined,
  secret: string,
): Promise<SessionData | undefined> {
  if (!seal) return undefined;
  const data = await unsealSession(seal, secret);
  if (!data || !isUuid(data.photographerId)) return undefined;
  const rows = await db
    .select({ id: photographer.id })
    .from(photographer)
    .where(
      and(
        eq(photographer.id, data.photographerId),
        eq(photographer.sessionVersion, data.sessionVersion),
      ),
    );
  return rows.length > 0 ? data : undefined;
}

export type CookieOptions = {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  maxAge: number;
};

/** `Secure` everywhere but a local host, where the browser would drop it over plain HTTP. */
export function sessionCookieOptions(host: string | null): CookieOptions {
  const hostname = (host ?? "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  const local = ["localhost", "127.0.0.1", "::1"].includes(hostname);
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: !local,
    path: "/",
    maxAge: SESSION_MAX_AGE,
  };
}
