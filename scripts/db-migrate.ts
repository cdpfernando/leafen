import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import type { Db } from "../lib/db/client.ts";
import { migrateWithReset } from "../lib/db/migrate.ts";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("db:migrate: DATABASE_URL não está definida");
  process.exit(1);
}

const client = new pg.Client({
  connectionString,
  application_name: "leafen-migrate",
});

try {
  await client.connect();
  const db = drizzle(client) as unknown as Db;
  const outcome = await migrateWithReset(
    db,
    migrate as unknown as Parameters<typeof migrateWithReset>[1],
    "drizzle",
  );
  console.log(
    outcome.reset
      ? `db:migrate: histórico não bate com drizzle/; banco zerado e ${outcome.applied} migração(ões) aplicada(s)`
      : `db:migrate: ${outcome.applied} migração(ões) nova(s) aplicada(s)`,
  );
} catch (error) {
  console.error("db:migrate: falhou", error);
  process.exitCode = 1;
} finally {
  await client.end();
}
