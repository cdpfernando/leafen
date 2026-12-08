import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, describe, expect, it } from "vitest";
import type { Db } from "../lib/db/client.ts";
import { type MigrateFn, migrateWithReset } from "../lib/db/migrate.ts";
import { freshDb, rows } from "./f2-db.ts";

const root = join(import.meta.dirname, "..");
const scratchRoot = join(root, "node_modules", ".cache", "f2-schema-test");
mkdirSync(scratchRoot, { recursive: true });
const scratch = mkdtempSync(join(scratchRoot, "run-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

type Journal = {
  entries: Array<{
    idx: number;
    when: number;
    tag: string;
    breakpoints: boolean;
  }>;
};

/** A copy of `drizzle/`, optionally with its first migration rewritten and a second one added. */
function migrationsFolder(
  name: string,
  options: { rewriteFirst?: boolean; addSecond?: boolean },
): string {
  const folder = join(scratch, name);
  cpSync(join(root, "drizzle"), folder, { recursive: true });
  const journalPath = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as Journal;
  // The F2 migration alone: later features' migrations are not what these tests are about.
  const first = journal.entries[0];
  for (const later of journal.entries.slice(1))
    rmSync(join(folder, `${later.tag}.sql`));
  journal.entries = [first];
  if (options.rewriteFirst) {
    const file = join(folder, `${first.tag}.sql`);
    writeFileSync(
      file,
      `${readFileSync(file, "utf8")}\n-- reescrita (squash)\n`,
    );
  }
  if (options.addSecond) {
    const tag = "0001_extra";
    writeFileSync(
      join(folder, `${tag}.sql`),
      'CREATE TABLE "extra" ("x" integer);',
    );
    journal.entries.push({ ...first, idx: 1, when: first.when + 1, tag });
  }
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

async function emptyDb(): Promise<{ db: Db; client: PGlite }> {
  const client = new PGlite();
  return { db: drizzle(client) as unknown as Db, client };
}

const runMigrate = migrate as unknown as MigrateFn;

async function tables(client: PGlite): Promise<string[]> {
  return (
    await rows<{ table_name: string }>(
      client,
      "select table_name from information_schema.tables where table_schema = 'public' order by 1",
    )
  ).map((row) => row.table_name);
}

async function history(client: PGlite): Promise<string[]> {
  return (
    await rows<{ hash: string }>(
      client,
      "select hash from drizzle.__drizzle_migrations order by created_at",
    )
  ).map((row) => row.hash);
}

describe("db:migrate", () => {
  it("aplica só as migrações que faltam e mantém as linhas", async () => {
    const { db, client } = await emptyDb();
    await migrateWithReset(db, runMigrate, migrationsFolder("a", {}));
    await client.query(
      "insert into photographer (email, password_hash, business_name) values ('ana@example.com', 'h', 'Ana')",
    );

    const outcome = await migrateWithReset(
      db,
      runMigrate,
      migrationsFolder("ab", { addSecond: true }),
    );

    expect(outcome).toEqual({ reset: false, applied: 1 });
    expect(await tables(client)).toContain("extra");
    expect(await rows(client, "select email from photographer")).toEqual([
      { email: "ana@example.com" },
    ]);
    expect(await history(client)).toHaveLength(2);
  });

  it("zera os schemas e aplica tudo quando o histórico não é prefixo da pasta", async () => {
    const { db, client } = await emptyDb();
    await migrateWithReset(
      db,
      runMigrate,
      migrationsFolder("ab2", { addSecond: true }),
    );
    await client.query(
      "insert into photographer (email, password_hash, business_name) values ('ana@example.com', 'h', 'Ana')",
    );
    const rewritten = migrationsFolder("rewritten", { rewriteFirst: true });

    const outcome = await migrateWithReset(db, runMigrate, rewritten);

    expect(outcome).toEqual({ reset: true, applied: 1 });
    expect(await tables(client)).toEqual([
      "consumed_invite",
      "photographer",
      "photographer_logo",
    ]);
    expect(await rows(client, "select * from photographer")).toEqual([]);
    const sql = readFileSync(join(rewritten, "0000_init.sql"), "utf8");
    const { createHash } = await import("node:crypto");
    expect(await history(client)).toEqual([
      createHash("sha256").update(sql).digest("hex"),
    ]);
  });

  it("aplica tudo num banco vazio", async () => {
    const { db, client } = await emptyDb();
    const outcome = await migrateWithReset(
      db,
      runMigrate,
      migrationsFolder("empty", { addSecond: true }),
    );
    expect(outcome).toEqual({ reset: false, applied: 2 });
    expect(await tables(client)).toEqual([
      "consumed_invite",
      "extra",
      "photographer",
      "photographer_logo",
    ]);
  });
});

describe("banco", () => {
  const insert =
    "insert into photographer (email, password_hash, business_name) values ($1, 'h', 'Nome') returning id";

  it("recusa o mesmo e-mail duas vezes", async () => {
    const { client } = await freshDb();
    await client.query(insert, ["ana@example.com"]);
    await expect(client.query(insert, ["ana@example.com"])).rejects.toThrow(
      /photographer_email_unique/,
    );
  });

  it("recusa e-mail com maiúscula ou espaço nas pontas", async () => {
    const { client } = await freshDb();
    for (const email of [
      "Ana@example.com",
      " ana@example.com",
      "ana@example.com ",
    ]) {
      await expect(client.query(insert, [email]), email).rejects.toThrow(
        /photographer_email_normalized/,
      );
    }
  });

  it("apagar o fotógrafo apaga o logo e os convites consumidos dele", async () => {
    const { client } = await freshDb();
    const [ana] = await rows<{ id: string }>(client, insert, [
      "ana@example.com",
    ]);
    const [bia] = await rows<{ id: string }>(client, insert, [
      "bia@example.com",
    ]);
    for (const [who, code] of [
      [ana.id, "a1"],
      [ana.id, "a2"],
      [bia.id, "b1"],
    ]) {
      await client.query(
        "insert into consumed_invite (code_hash, photographer_id) values ($1, $2)",
        [code, who],
      );
    }
    for (const who of [ana.id, bia.id]) {
      await client.query(
        "insert into photographer_logo (photographer_id, content, updated_at) values ($1, '\\x89504e47', now())",
        [who],
      );
    }

    await client.query("delete from photographer where id = $1", [ana.id]);

    expect(
      await rows(client, "select photographer_id from photographer_logo"),
    ).toEqual([{ photographer_id: bia.id }]);
    expect(
      await rows(
        client,
        "select code_hash, photographer_id from consumed_invite",
      ),
    ).toEqual([{ code_hash: "b1", photographer_id: bia.id }]);
  });

  it("as tabelas têm as colunas e as restrições do door 2", async () => {
    const { client } = await freshDb();
    const columns = await rows<{
      table_name: string;
      column_name: string;
      data_type: string;
      is_nullable: string;
      column_default: string | null;
    }>(
      client,
      `select table_name, column_name, data_type, is_nullable, column_default
         from information_schema.columns where table_schema = 'public'
          and table_name in ('consumed_invite', 'photographer', 'photographer_logo')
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
      ["consumed_invite", "code_hash", "text", "NO", null],
      ["consumed_invite", "photographer_id", "uuid", "NO", null],
      [
        "consumed_invite",
        "consumed_at",
        "timestamp with time zone",
        "NO",
        "now()",
      ],
      ["photographer", "id", "uuid", "NO", "gen_random_uuid()"],
      ["photographer", "email", "text", "NO", null],
      ["photographer", "password_hash", "text", "NO", null],
      ["photographer", "business_name", "text", "NO", null],
      ["photographer", "session_version", "integer", "NO", "1"],
      ["photographer", "created_at", "timestamp with time zone", "NO", "now()"],
      ["photographer_logo", "photographer_id", "uuid", "NO", null],
      ["photographer_logo", "content", "bytea", "NO", null],
      [
        "photographer_logo",
        "updated_at",
        "timestamp with time zone",
        "NO",
        null,
      ],
    ]);

    const constraints = await rows<{
      table: string;
      type: string;
      definition: string;
    }>(
      client,
      `select conrelid::regclass::text as table, contype as type, pg_get_constraintdef(oid) as definition
         from pg_constraint where connamespace = 'public'::regnamespace and contype in ('c', 'f', 'p', 'u')
          and conrelid::regclass::text in ('consumed_invite', 'photographer', 'photographer_logo') order by 1, 2, 3`,
    );
    expect(constraints).toEqual([
      {
        table: "consumed_invite",
        type: "f",
        definition:
          "FOREIGN KEY (photographer_id) REFERENCES photographer(id) ON DELETE CASCADE",
      },
      {
        table: "consumed_invite",
        type: "p",
        definition: "PRIMARY KEY (code_hash)",
      },
      {
        table: "photographer",
        type: "c",
        definition: "CHECK ((email = lower(btrim(email))))",
      },
      { table: "photographer", type: "p", definition: "PRIMARY KEY (id)" },
      { table: "photographer", type: "u", definition: "UNIQUE (email)" },
      {
        table: "photographer_logo",
        type: "f",
        definition:
          "FOREIGN KEY (photographer_id) REFERENCES photographer(id) ON DELETE CASCADE",
      },
      {
        table: "photographer_logo",
        type: "p",
        definition: "PRIMARY KEY (photographer_id)",
      },
    ]);
  });
});

/** Runs `drizzle-kit generate` from `schema` into a copy of `drizzle/`; returns the new files. */
function generatedFiles(name: string, schema: string): string[] {
  const out = join(scratch, name);
  cpSync(join(root, "drizzle"), out, { recursive: true });
  const config = join(scratch, `${name}.config.json`);
  // drizzle-kit globs the paths: relative to the root, with forward slashes, also on Windows
  const posix = (path: string) => relative(root, path).replaceAll("\\", "/");
  writeFileSync(
    config,
    JSON.stringify({
      dialect: "postgresql",
      schema: posix(schema),
      out: posix(out),
    }),
  );
  const before = new Set(readdirSync(out));
  execFileSync(
    process.execPath,
    [
      join(root, "node_modules", "drizzle-kit", "bin.cjs"),
      "generate",
      `--config=${config}`,
    ],
    { cwd: root, stdio: "pipe" },
  );
  return readdirSync(out).filter((file) => !before.has(file));
}

describe("migrações", () => {
  it("drizzle/ está em dia com o schema", () => {
    expect(
      generatedFiles("current", join(root, "lib", "db", "schema.ts")),
    ).toEqual([]);
  }, 60_000);

  it("uma coluna nova sem drizzle-kit generate é apontada", () => {
    const mutant = join(scratch, "schema-mutant.ts");
    const source = readFileSync(join(root, "lib", "db", "schema.ts"), "utf8");
    const changed = source.replace(
      '    businessName: text("business_name").notNull(),',
      '    businessName: text("business_name").notNull(),\n    nickname: text("nickname"),',
    );
    expect(changed).not.toBe(source);
    writeFileSync(mutant, changed);
    const added = generatedFiles("mutant", mutant);
    expect(added.filter((file) => file.endsWith(".sql"))).toHaveLength(1);
  }, 60_000);
});
