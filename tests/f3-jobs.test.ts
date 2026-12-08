import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../lib/db/client.ts";
import {
  createJob,
  deleteJob,
  findDraftJob,
  JOB_MESSAGES,
  listJobs,
  updateJob,
} from "../lib/jobs.ts";
import type { Storage } from "../lib/storage.ts";
import type { Substitute } from "../scripts/s3-substitute-lib.ts";
import { freshDb, rows } from "./f2-db.ts";
import { testStorage } from "./f3-env.ts";

let db: Db;
let client: PGlite;
let storage: Storage;
let substitute: Substitute;

beforeAll(async () => {
  ({ substitute, storage } = await testStorage());
});
afterAll(() => substitute.close());
beforeEach(async () => {
  ({ db, client } = await freshDb());
  substitute.clearFaults();
  substitute.objects.clear();
});

async function photographer(email: string): Promise<string> {
  const [row] = await rows<{ id: string }>(
    client,
    "insert into photographer (email, password_hash, business_name) values ($1, 'x', 'Estúdio') returning id",
    [email],
  );
  return row.id;
}

async function addPhoto(
  jobId: string,
  name: string,
  status = "ready",
): Promise<string> {
  const [row] = await rows<{ id: string }>(
    client,
    "insert into photo (job_id, file_name, byte_size, status) values ($1, $2, 10, $3) returning id",
    [jobId, name, status],
  );
  return row.id;
}

const valid = {
  clientName: "Clara Mendes",
  clientEmail: "clara@email.com.br",
  packageSize: "30",
};

async function newJob(owner: string, input = valid): Promise<string> {
  const result = await createJob(db, owner, input);
  if (!result.ok) throw new Error("job");
  return result.id;
}

describe("criar", () => {
  it("grava em draft com nome e e-mail aparados e o e-mail em minúsculas", async () => {
    const owner = await photographer("a@example.com");
    const result = await createJob(db, owner, {
      clientName: "  Clara Mendes ",
      clientEmail: " Clara@Email.com.br",
      packageSize: "30",
    });
    expect(result.ok).toBe(true);
    const stored = await rows(
      client,
      "select photographer_id, client_name, client_email, package_size, status from job",
    );
    expect(stored).toEqual([
      {
        photographer_id: owner,
        client_name: "Clara Mendes",
        client_email: "clara@email.com.br",
        package_size: 30,
        status: "draft",
      },
    ]);
  });

  it("pacote 1 e 1000 são aceitos", async () => {
    const owner = await photographer("a@example.com");
    for (const packageSize of ["1", "1000"]) {
      const result = await createJob(db, owner, { ...valid, packageSize });
      expect(result.ok, packageSize).toBe(true);
    }
    const sizes = await rows<{ package_size: number }>(
      client,
      "select package_size from job order by package_size",
    );
    expect(sizes.map((r) => r.package_size)).toEqual([1, 1000]);
  });

  it("pacote fora de 1 a 1000 ou que não é inteiro não grava nada", async () => {
    const owner = await photographer("a@example.com");
    for (const packageSize of ["0", "1001", "30.5", "abc", ""]) {
      const result = await createJob(db, owner, { ...valid, packageSize });
      expect(result, packageSize).toEqual({
        ok: false,
        fieldErrors: { packageSize: JOB_MESSAGES.packageSize },
      });
    }
    expect(await rows(client, "select id from job")).toEqual([]);
    expect(
      (await createJob(db, owner, { ...valid, packageSize: "30" })).ok,
    ).toBe(true);
    expect(JOB_MESSAGES.packageSize).toBe("Informe um número de 1 a 1000.");
  });

  it("limites do nome do cliente e formato do e-mail", async () => {
    const owner = await photographer("a@example.com");
    const accepted: Array<Partial<typeof valid>> = [
      { clientName: "a".repeat(80) },
      { clientEmail: "clara.mendes@email.com.br" },
    ];
    for (const change of accepted)
      expect(
        (await createJob(db, owner, { ...valid, ...change })).ok,
        JSON.stringify(change),
      ).toBe(true);
    const before = (await rows(client, "select id from job")).length;

    const name = "Informe o nome do cliente, com até 80 caracteres.";
    const email = "Informe um e-mail válido.";
    expect(JOB_MESSAGES.clientName).toBe(name);
    expect(JOB_MESSAGES.clientEmail).toBe(email);
    const refused: Array<[Partial<typeof valid>, object]> = [
      [{ clientName: "a".repeat(81) }, { clientName: name }],
      [{ clientName: "   " }, { clientName: name }],
      [{ clientEmail: "clara@email" }, { clientEmail: email }],
      [{ clientEmail: "clara mendes@email.com.br" }, { clientEmail: email }],
      [
        { clientName: "   ", clientEmail: "clara@email" },
        { clientName: name, clientEmail: email },
      ],
    ];
    for (const [change, fieldErrors] of refused)
      expect(
        await createJob(db, owner, { ...valid, ...change }),
        JSON.stringify(change),
      ).toEqual({ ok: false, fieldErrors });
    expect((await rows(client, "select id from job")).length).toBe(before);
  });
});

describe("editar", () => {
  it("salva com as regras de criar e a recusa não muda nada", async () => {
    const owner = await photographer("a@example.com");
    const id = await newJob(owner);
    const other = await newJob(owner, { ...valid, clientName: "Outro" });

    expect(
      await updateJob(db, owner, id, {
        clientName: " Ana Souza ",
        clientEmail: " Ana@Email.COM ",
        packageSize: "48",
      }),
    ).toEqual({ ok: true });
    const read = async (jobId: string) =>
      (
        await rows(
          client,
          "select client_name, client_email, package_size from job where id = $1",
          [jobId],
        )
      )[0];
    expect(await read(id)).toEqual({
      client_name: "Ana Souza",
      client_email: "ana@email.com",
      package_size: 48,
    });
    expect(await read(other)).toEqual({
      client_name: "Outro",
      client_email: "clara@email.com.br",
      package_size: 30,
    });

    const refused = await updateJob(db, owner, id, {
      clientName: "Mudou",
      clientEmail: "ana@email.com",
      packageSize: "1001",
    });
    expect(refused).toEqual({
      ok: false,
      fieldErrors: { packageSize: JOB_MESSAGES.packageSize },
    });
    expect(await read(id)).toEqual({
      client_name: "Ana Souza",
      client_email: "ana@email.com",
      package_size: 48,
    });
  });
});

describe("lista", () => {
  it("só os trabalhos dela, o mais novo primeiro, com as fotos em qualquer estado", async () => {
    const a = await photographer("a@example.com");
    const b = await photographer("b@example.com");
    const ten = await newJob(a, { ...valid, clientName: "Às 10:00" });
    const tenOne = await newJob(a, { ...valid, clientName: "Às 10:01" });
    await rows(client, "update job set created_at = $1 where id = $2", [
      "2026-12-07T13:00:00Z",
      ten,
    ]);
    await rows(client, "update job set created_at = $1 where id = $2", [
      "2026-12-07T13:01:00Z",
      tenOne,
    ]);
    await addPhoto(tenOne, "a.jpg", "uploading");
    await addPhoto(tenOne, "b.jpg", "failed");
    await addPhoto(ten, "c.jpg", "ready");
    const theirs = await newJob(b, { ...valid, clientName: "De B" });
    await addPhoto(theirs, "d.jpg");
    await addPhoto(theirs, "e.jpg");

    const list = await listJobs(db, a);
    expect(
      list.map((j) => [j.clientName, j.photoCount, j.status, j.packageSize]),
    ).toEqual([
      ["Às 10:01", 2, "draft", 30],
      ["Às 10:00", 1, "draft", 30],
    ]);
    expect(list[0].createdAt.toISOString()).toBe("2026-12-07T13:01:00.000Z");
  });
});

describe("posse", () => {
  it("só a dona acha o trabalho em draft", async () => {
    const a = await photographer("a@example.com");
    const b = await photographer("b@example.com");
    const mine = await newJob(a);
    const selecting = await newJob(a);
    await rows(client, "update job set status = 'in_selection' where id = $1", [
      selecting,
    ]);
    expect((await findDraftJob(db, a, mine))?.id).toBe(mine);
    expect(await findDraftJob(db, b, mine)).toBeUndefined();
    expect(
      await findDraftJob(db, a, "00000000-0000-4000-8000-000000000000"),
    ).toBeUndefined();
    expect(await findDraftJob(db, a, "nao-e-uuid")).toBeUndefined();
    expect(await findDraftJob(db, a, selecting)).toBeUndefined();

    expect(await updateJob(db, b, mine, valid)).toEqual({
      ok: false,
      notFound: true,
    });
    expect(await deleteJob(db, storage, b, mine)).toEqual({
      ok: false,
      notFound: true,
    });
    expect(await deleteJob(db, storage, a, selecting)).toEqual({
      ok: false,
      notFound: true,
    });
    expect((await rows(client, "select id from job")).length).toBe(2);
  });
});

describe("apagar", () => {
  async function jobWithObjects(owner: string) {
    const id = await newJob(owner);
    const keys: string[] = [];
    for (const [name, status, files] of [
      ["pronta.jpg", "ready", ["original", "preview.jpg"]],
      ["falhou.jpg", "failed", ["original"]],
      ["enviando.jpg", "uploading", ["original"]],
    ] as const) {
      const photoId = await addPhoto(id, name, status);
      for (const file of files) {
        const key = `photographers/${owner}/jobs/${id}/photos/${photoId}/${file}`;
        await storage.write(key, new Uint8Array([1]), "image/jpeg");
        keys.push(key);
      }
    }
    return { id, keys };
  }

  it("apaga os objetos do prefixo e depois as linhas e deixa os de outro trabalho", async () => {
    const owner = await photographer("a@example.com");
    const target = await jobWithObjects(owner);
    const kept = await jobWithObjects(owner);

    expect(await deleteJob(db, storage, owner, target.id)).toEqual({
      ok: true,
    });
    const left = [...substitute.objects.keys()];
    expect(
      left.filter((k) =>
        k.startsWith(`photographers/${owner}/jobs/${target.id}/`),
      ),
    ).toEqual([]);
    expect(left.sort()).toEqual([...kept.keys].sort());
    expect(
      await rows(client, "select id from job where id = $1", [target.id]),
    ).toEqual([]);
    expect(
      await rows(client, "select id from photo where job_id = $1", [target.id]),
    ).toEqual([]);
    expect(
      (await rows(client, "select id from photo where job_id = $1", [kept.id]))
        .length,
    ).toBe(3);
  });

  it("falha do armazenamento no 2º objeto não apaga linha e a nova tentativa apaga tudo", async () => {
    const owner = await photographer("a@example.com");
    const target = await jobWithObjects(owner);
    // keys are listed in order; the 2nd one refuses
    const second = [...target.keys].sort()[1];
    substitute.failDeletesContaining(second);

    expect(await deleteJob(db, storage, owner, target.id)).toEqual({
      ok: false,
      storageFailed: true,
    });
    expect(
      (await rows(client, "select id from job where id = $1", [target.id]))
        .length,
    ).toBe(1);
    expect(
      (
        await rows(client, "select id from photo where job_id = $1", [
          target.id,
        ])
      ).length,
    ).toBe(3);
    expect(substitute.objects.has(second)).toBe(true);

    substitute.clearFaults();
    expect(await deleteJob(db, storage, owner, target.id)).toEqual({
      ok: true,
    });
    expect(substitute.objects.size).toBe(0);
    expect(await rows(client, "select id from job")).toEqual([]);
    expect(await rows(client, "select id from photo")).toEqual([]);
  });
});
