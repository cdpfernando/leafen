import { type SQL, sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import type { Db } from "./client.ts";

export type MigrateFn = (
  db: Db,
  config: { migrationsFolder: string },
) => Promise<void>;

export type MigrateOutcome = { reset: boolean; applied: number };

// `pg` and PGlite both answer `execute` with `{ rows }`.
async function rows<T>(db: Db, query: SQL): Promise<T[]> {
  const result = (await db.execute(query)) as unknown as { rows: T[] };
  return result.rows;
}

async function storedHashes(db: Db): Promise<string[]> {
  const [table] = await rows<{ exists: boolean }>(
    db,
    sql`select to_regclass('drizzle.__drizzle_migrations') is not null as exists`,
  );
  if (!table?.exists) return [];
  const stored = await rows<{ hash: string }>(
    db,
    sql`select hash from drizzle.__drizzle_migrations order by created_at, id`,
  );
  return stored.map((row) => row.hash);
}

/**
 * Applies the migrations in `folder`. Until the MVP ships (AD-033) the folder may be rewritten:
 * when the history stored in the database is not a prefix of the folder, the schemas `public`
 * and `drizzle` are dropped and every migration runs again.
 */
export async function migrateWithReset(
  db: Db,
  migrate: MigrateFn,
  folder: string,
): Promise<MigrateOutcome> {
  const files = readMigrationFiles({ migrationsFolder: folder });
  const stored = await storedHashes(db);
  const isPrefix =
    stored.length <= files.length &&
    stored.every((hash, index) => hash === files[index].hash);

  if (!isPrefix) {
    await db.execute(sql`drop schema if exists drizzle cascade`);
    await db.execute(sql`drop schema if exists public cascade`);
    await db.execute(sql`create schema public`);
  }
  await migrate(db, { migrationsFolder: folder });
  return {
    reset: !isPrefix,
    applied: isPrefix ? files.length - stored.length : files.length,
  };
}
