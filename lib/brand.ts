import { eq, sql } from "drizzle-orm";
import type { FieldErrors } from "./account.ts";
import type { Db } from "./db/client.ts";
import { photographer, photographerLogo } from "./db/schema.ts";
import { MESSAGES } from "./messages.ts";
import { isUuid } from "./session.ts";
import { businessNameError } from "./validation.ts";

/** 2 MB, read as 2 MiB (plan, Assumptions). */
export const LOGO_MAX_BYTES = 2_097_152;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** A PNG by its content, never by its file name. */
export function isAcceptableLogo(bytes: Uint8Array): boolean {
  return (
    bytes.length <= LOGO_MAX_BYTES &&
    PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)
  );
}

export type Brand = {
  businessName: string;
  /** The logo's version, from `updated_at`; undefined with no logo. */
  logoVersion: string | undefined;
};

const logoVersion = sql<string>`(extract(epoch from ${photographerLogo.updatedAt}) * 1000000)::bigint::text`;

/** Every read and write takes the photographer from the session (AC 45). */
export async function getBrand(
  db: Db,
  photographerId: string,
): Promise<Brand | undefined> {
  const rows = await db
    .select({ businessName: photographer.businessName, logoVersion })
    .from(photographer)
    .leftJoin(
      photographerLogo,
      eq(photographerLogo.photographerId, photographer.id),
    )
    .where(eq(photographer.id, photographerId));
  const row = rows[0];
  if (!row) return undefined;
  return {
    businessName: row.businessName,
    logoVersion: row.logoVersion ?? undefined,
  };
}

export type SaveBrandResult =
  | { ok: true }
  | { ok: false; fieldErrors: FieldErrors & { logo?: string } };

/** One send is one change: with any field refused, nothing is written. */
export async function saveBrand(
  db: Db,
  photographerId: string,
  input: { businessName: string; logo: Uint8Array | undefined },
): Promise<SaveBrandResult> {
  const fieldErrors: FieldErrors & { logo?: string } = {};
  const nameError = businessNameError(input.businessName);
  if (nameError) fieldErrors.businessName = nameError;
  if (input.logo && !isAcceptableLogo(input.logo))
    fieldErrors.logo = MESSAGES.logo;
  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };

  const logo = input.logo;
  await db.transaction(async (tx) => {
    await tx
      .update(photographer)
      .set({ businessName: input.businessName.trim() })
      .where(eq(photographer.id, photographerId));
    if (logo) {
      await tx
        .insert(photographerLogo)
        .values({ photographerId, content: logo, updatedAt: sql`now()` })
        .onConflictDoUpdate({
          target: photographerLogo.photographerId,
          set: { content: logo, updatedAt: sql`now()` },
        });
    }
  });
  return { ok: true };
}

export type Logo = { content: Uint8Array; etag: string };

/** The public logo (door 7); undefined for a photographer with no logo, an unknown id, or not a uuid. */
export async function getLogo(db: Db, id: string): Promise<Logo | undefined> {
  if (!isUuid(id)) return undefined;
  const rows = await db
    .select({ content: photographerLogo.content, version: logoVersion })
    .from(photographerLogo)
    .where(eq(photographerLogo.photographerId, id));
  const row = rows[0];
  if (!row) return undefined;
  return { content: row.content, etag: `"${row.version}"` };
}
