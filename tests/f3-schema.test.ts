import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb, rows } from "./f2-db.ts";

let client: PGlite;

beforeEach(async () => {
  ({ client } = await freshDb());
});

async function photographer(email: string): Promise<string> {
  const [row] = await rows<{ id: string }>(
    client,
    "insert into photographer (email, password_hash, business_name) values ($1, 'x', 'Estúdio') returning id",
    [email],
  );
  return row.id;
}

async function job(owner: string): Promise<string> {
  const [row] = await rows<{ id: string }>(
    client,
    "insert into job (photographer_id, client_name, client_email, package_size) values ($1, 'Clara', 'clara@example.com', 30) returning id",
    [owner],
  );
  return row.id;
}

async function refused(query: string, params: unknown[] = []) {
  await expect(client.query(query, params), query).rejects.toThrow();
}

describe("banco", () => {
  it("job e photo têm as colunas e as restrições do door 3", async () => {
    const columns = await rows<{
      table_name: string;
      column_name: string;
      data_type: string;
      is_nullable: string;
      column_default: string | null;
    }>(
      client,
      `select table_name, column_name, data_type, is_nullable, column_default
       from information_schema.columns where table_name in ('job', 'photo')
       order by table_name, ordinal_position`,
    );
    expect(
      columns.map((c) => [
        c.table_name,
        c.column_name,
        c.data_type,
        c.is_nullable,
        c.column_default,
      ]),
    ).toEqual([
      ["job", "id", "uuid", "NO", "gen_random_uuid()"],
      ["job", "photographer_id", "uuid", "NO", null],
      ["job", "client_name", "text", "NO", null],
      ["job", "client_email", "text", "NO", null],
      ["job", "package_size", "integer", "NO", null],
      ["job", "status", "text", "NO", "'draft'::text"],
      ["job", "created_at", "timestamp with time zone", "NO", "now()"],
      ["photo", "id", "uuid", "NO", "gen_random_uuid()"],
      ["photo", "job_id", "uuid", "NO", null],
      ["photo", "file_name", "text", "NO", null],
      ["photo", "byte_size", "bigint", "NO", null],
      ["photo", "status", "text", "NO", "'uploading'::text"],
      ["photo", "created_at", "timestamp with time zone", "NO", "now()"],
    ]);

    const keys = await rows<{
      table_name: string;
      constraint_type: string;
      definition: string;
    }>(
      client,
      `select c.conrelid::regclass::text as table_name, c.contype as constraint_type,
              pg_get_constraintdef(c.oid) as definition
       from pg_constraint c where c.conrelid::regclass::text in ('job', 'photo')
       order by 1, 2, 3`,
    );
    const definitions = keys.map(
      (k) => `${k.table_name} ${k.constraint_type} ${k.definition}`,
    );
    expect(definitions).toEqual(
      expect.arrayContaining([
        "job p PRIMARY KEY (id)",
        "job f FOREIGN KEY (photographer_id) REFERENCES photographer(id)",
        "photo p PRIMARY KEY (id)",
        "photo f FOREIGN KEY (job_id) REFERENCES job(id) ON DELETE CASCADE",
        "photo u UNIQUE (job_id, file_name)",
      ]),
    );
    expect(definitions.filter((d) => d.startsWith("job c")).length).toBe(2);
    expect(definitions.filter((d) => d.startsWith("photo c")).length).toBe(1);

    const indexes = await rows<{ indexdef: string }>(
      client,
      "select indexdef from pg_indexes where tablename = 'job'",
    );
    expect(indexes.map((i) => i.indexdef).join("\n")).toMatch(
      /USING btree \(photographer_id\)/,
    );
  });

  it("recusa e-mail não normalizado, status fora da lista e nome repetido no trabalho", async () => {
    const owner = await photographer("a@example.com");
    for (const email of ["Clara@example.com", " clara@example.com"])
      await refused(
        "insert into job (photographer_id, client_name, client_email, package_size) values ($1, 'C', $2, 1)",
        [owner, email],
      );
    for (const status of [
      "draft",
      "in_selection",
      "selection_done",
      "delivered",
      "expired",
    ])
      await client.query(
        "insert into job (photographer_id, client_name, client_email, package_size, status) values ($1, 'C', 'c@example.com', 1, $2)",
        [owner, status],
      );
    await refused(
      "insert into job (photographer_id, client_name, client_email, package_size, status) values ($1, 'C', 'c@example.com', 1, 'publicado')",
      [owner],
    );

    const id = await job(owner);
    for (const status of ["uploading", "ready", "failed"])
      await client.query(
        "insert into photo (job_id, file_name, byte_size, status) values ($1, $2, 1, $3)",
        [id, `${status}.jpg`, status],
      );
    await refused(
      "insert into photo (job_id, file_name, byte_size, status) values ($1, 'x.jpg', 1, 'pronta')",
      [id],
    );
    await refused(
      "insert into photo (job_id, file_name, byte_size) values ($1, 'ready.jpg', 2)",
      [id],
    );
    // the same name in another job is another photo
    const other = await job(owner);
    await client.query(
      "insert into photo (job_id, file_name, byte_size) values ($1, 'ready.jpg', 2)",
      [other],
    );
  });

  it("apagar o trabalho apaga as fotos e apagar a fotógrafa com trabalho falha", async () => {
    const owner = await photographer("a@example.com");
    const id = await job(owner);
    const kept = await job(owner);
    for (const target of [id, kept])
      await client.query(
        "insert into photo (job_id, file_name, byte_size) values ($1, 'a.jpg', 1)",
        [target],
      );
    await client.query("delete from job where id = $1", [id]);
    expect(
      await rows(client, "select job_id from photo order by job_id"),
    ).toEqual([{ job_id: kept }]);

    await refused("delete from photographer where id = $1", [owner]);
    expect((await rows(client, "select id from photographer")).length).toBe(1);
  });
});
