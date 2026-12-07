import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool, type PoolConfig } from "pg";
import * as schema from "./schema.ts";

/** Any Drizzle Postgres database over this schema: `pg` in the app, PGlite in the tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * A parked connection closes in 10 s, well inside Railway's sleep window (AD-024, door 9), and
 * nothing connects until the first query of a request.
 */
export function poolConfig(connectionString: string | undefined): PoolConfig {
  return {
    connectionString,
    idleTimeoutMillis: 10_000,
    allowExitOnIdle: true,
    application_name: "leafen-app",
  };
}

type Shared = { db?: Db };
// The proxy and the app routes are bundled apart; one pool per process all the same.
const shared = globalThis as typeof globalThis & { __leafenDb?: Shared };

export function getDb(): Db {
  shared.__leafenDb ??= {};
  const holder = shared.__leafenDb;
  if (!holder.db) {
    const pool = new Pool(poolConfig(process.env.DATABASE_URL));
    holder.db = drizzle(pool, { schema });
  }
  return holder.db;
}
