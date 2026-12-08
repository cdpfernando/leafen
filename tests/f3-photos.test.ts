import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../lib/db/client.ts";
import * as schema from "../lib/db/schema.ts";
import { createJob } from "../lib/jobs.ts";
import { deletePhoto, registerPhoto } from "../lib/photos.ts";
import type { Storage } from "../lib/storage.ts";
import type { Substitute } from "../scripts/s3-substitute-lib.ts";
import { freshDb, rows } from "./f2-db.ts";
import { testStorage } from "./f3-env.ts";

let db: Db;
let client: PGlite;
let storage: Storage;
let substitute: Substitute;
let owner: string;
let jobId: string;

beforeAll(async () => {
  ({ substitute, storage } = await testStorage());
});
afterAll(() => substitute.close());
beforeEach(async () => {
  ({ db, client } = await freshDb());
  substitute.clearFaults();
  substitute.objects.clear();
  owner = await photographer("dona@example.com");
  jobId = await newJob(owner, "Clara Mendes", "clara.mendes@email.com.br");
});

async function photographer(email: string): Promise<string> {
  const [row] = await rows<{ id: string }>(
    client,
    "insert into photographer (email, password_hash, business_name) values ($1, 'x', 'Estúdio') returning id",
    [email],
  );
  return row.id;
}

async function newJob(
  photographerId: string,
  clientName = "Cliente",
  clientEmail = "cliente@example.com",
): Promise<string> {
  const result = await createJob(db, photographerId, {
    clientName,
    clientEmail,
    packageSize: "30",
  });
  if (!result.ok) throw new Error("job");
  return result.id;
}

const jpeg = (fileName: string, byteSize = 4_000_000) => ({
  fileName,
  byteSize,
  contentType: "image/jpeg",
});

async function register(body: unknown, job = jobId) {
  return registerPhoto(db, storage, owner, job, body);
}

async function photoRows() {
  return rows<{ id: string; file_name: string; status: string }>(
    client,
    "select id, file_name, status from photo where job_id = $1 order by file_name",
    [jobId],
  );
}

async function insertPhotos(
  job: string,
  count: number,
  status = "ready",
  prefix = "IMG_",
) {
  await rows(
    client,
    `insert into photo (job_id, file_name, byte_size, status)
     select $1, $2 || lpad(n::text, 4, '0') || '.JPG', 1000, $3 from generate_series(1, $4) as n`,
    [job, prefix, status, count],
  );
}

describe("registro", () => {
  it("recusa tipo, tamanho e nome fora da regra sem gravar nada", async () => {
    const cases: Array<[unknown, number, string]> = [
      [
        { ...jpeg("a.heic"), contentType: "image/heic" },
        422,
        "unsupported_type",
      ],
      [jpeg("zero.jpg", 0), 422, "too_large"],
      [jpeg("grande.jpg", 52_428_801), 422, "too_large"],
      [jpeg("enorme.jpg", 1e20), 422, "too_large"],
      [jpeg("negativo.jpg", -1), 422, "too_large"],
      [jpeg(""), 422, "invalid_name"],
      [jpeg(`${"a".repeat(252)}.jpg`), 422, "invalid_name"],
      [jpeg("pasta/a.jpg"), 422, "invalid_name"],
      [jpeg("pasta\\a.jpg"), 422, "invalid_name"],
      ["texto", 400, "invalid_request"],
      [null, 400, "invalid_request"],
      [[], 400, "invalid_request"],
      [
        { fileName: "a.jpg", contentType: "image/jpeg" },
        400,
        "invalid_request",
      ],
      [{ ...jpeg("a.jpg"), byteSize: "10" }, 400, "invalid_request"],
      [{ ...jpeg("a.jpg"), byteSize: 1.5 }, 400, "invalid_request"],
    ];
    for (const [body, status, error] of cases)
      expect(await register(body), JSON.stringify(body)).toEqual({
        status,
        body: { error },
      });
    expect(await photoRows()).toEqual([]);

    const atLimit = await register(jpeg("limite.jpg", 52_428_800));
    expect(atLimit.status).toBe(201);
    const longest = await register(jpeg(`${"a".repeat(251)}.jpg`));
    expect(longest.status).toBe(201);
    const png = await register({
      fileName: "b.png",
      byteSize: 10,
      contentType: "image/png",
    });
    expect(png.status).toBe(201);
  });

  it("nome e tamanho de foto ready ou failed é pulado e de uploading devolve a mesma foto", async () => {
    const first = await register(jpeg("IMG_0001.JPG"));
    expect(first.status).toBe(201);
    const photoId = first.body.photoId as string;

    const again = await register(jpeg("IMG_0001.JPG"));
    expect(again.status).toBe(201);
    expect(again.body.photoId).toBe(photoId);
    expect(again.body.uploadUrl).toEqual(expect.any(String));

    for (const status of ["ready", "failed"]) {
      await rows(client, "update photo set status = $1 where id = $2", [
        status,
        photoId,
      ]);
      expect(await register(jpeg("IMG_0001.JPG")), status).toEqual({
        status: 200,
        body: { skipped: true },
      });
      expect(await photoRows()).toEqual([
        { id: photoId, file_name: "IMG_0001.JPG", status },
      ]);
    }
  });

  it("lote de 300 retomado com 120 ready e 1 uploading não duplica", async () => {
    const names = Array.from(
      { length: 300 },
      (_, i) => `IMG_${String(i + 1).padStart(4, "0")}.JPG`,
    );
    // the interrupted batch: 120 ready, the 121st registered and never sent
    await insertPhotos(jobId, 120, "ready");
    await rows(
      client,
      "insert into photo (job_id, file_name, byte_size) values ($1, 'IMG_0121.JPG', 1000)",
      [jobId],
    );
    const [pending] = await rows<{ id: string }>(
      client,
      "select id from photo where file_name = 'IMG_0121.JPG'",
    );

    const answers = [];
    for (const name of names) answers.push(await register(jpeg(name, 1000)));
    expect(answers.filter((a) => a.status === 200).length).toBe(120);
    const created = answers.filter((a) => a.status === 201);
    expect(created.length).toBe(180);
    expect(answers[120].body.photoId).toBe(pending.id);
    expect(answers.every((a) => a.status === 200 || a.status === 201)).toBe(
      true,
    );

    const stored = await photoRows();
    expect(stored.length).toBe(300);
    expect(new Set(stored.map((p) => p.file_name)).size).toBe(300);
  });

  it("mesmo nome com outro tamanho é recusado e nomes que só diferem na caixa são dois", async () => {
    expect((await register(jpeg("IMG_0001.JPG", 4_000_000))).status).toBe(201);
    expect(await register(jpeg("IMG_0001.JPG", 5_000_000))).toEqual({
      status: 409,
      body: { error: "name_taken" },
    });
    expect((await photoRows()).length).toBe(1);
    expect((await register(jpeg("img_0001.jpg", 5_000_000))).status).toBe(201);
    expect((await photoRows()).map((p) => p.file_name)).toEqual([
      "IMG_0001.JPG",
      "img_0001.jpg",
    ]);
  });

  it("teto de 1000 fotos vale com dois registros ao mesmo tempo", async () => {
    await insertPhotos(jobId, 999);
    const both = await Promise.all([
      register(jpeg("novo-a.jpg")),
      register(jpeg("novo-b.jpg")),
    ]);
    expect(both.map((a) => a.status).sort()).toEqual([201, 422]);
    expect(both.find((a) => a.status === 422)?.body).toEqual({
      error: "too_many_photos",
    });
    expect((await photoRows()).length).toBe(1000);

    expect(await register(jpeg("novo-c.jpg"))).toEqual({
      status: 422,
      body: { error: "too_many_photos" },
    });
    expect((await photoRows()).length).toBe(1000);

    const [one] = await photoRows();
    expect(await deletePhoto(db, storage, owner, jobId, one.id)).toEqual({
      ok: true,
    });
    expect((await register(jpeg("novo-c.jpg"))).status).toBe(201);
    expect((await photoRows()).length).toBe(1000);
  });

  it("o registro trava a linha do trabalho antes de contar as fotos", async () => {
    // PGlite runs one transaction at a time, so a race cannot show the lock; the SQL can.
    const queries: string[] = [];
    const logged = drizzle(client, {
      schema,
      logger: { logQuery: (query) => queries.push(query.toLowerCase()) },
    }) as unknown as Db;
    expect(
      (await registerPhoto(logged, storage, owner, jobId, jpeg("trava.jpg")))
        .status,
    ).toBe(201);
    const lock = queries.findIndex(
      (q) => /from "job"/.test(q) && /for update$/.test(q.trim()),
    );
    const counted = queries.findIndex((q) => /count\(\*\)/.test(q));
    const insert = queries.findIndex((q) =>
      q.startsWith('insert into "photo"'),
    );
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(counted).toBeGreaterThan(lock);
    expect(insert).toBeGreaterThan(counted);
  });

  it("a URL de envio aponta para a chave do original com 3600 s e o tipo assinado", async () => {
    const answer = await register(jpeg("Clara Mendes - IMG_0412.JPG"));
    expect(answer.status).toBe(201);
    const url = new URL(answer.body.uploadUrl as string);
    const photoId = answer.body.photoId as string;
    const key = `photographers/${owner}/jobs/${jobId}/photos/${photoId}/original`;
    expect(url.pathname).toBe(`/leafen-teste/${key}`);
    expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
    expect(url.searchParams.get("X-Amz-SignedHeaders")?.split(";")).toContain(
      "content-type",
    );
    for (const secret of [
      "Clara",
      "Mendes",
      "clara.mendes",
      "email.com.br",
      "IMG_0412",
    ])
      expect(decodeURIComponent(url.pathname)).not.toContain(secret);

    // the URL is a PUT for that key and that type, through the substitute
    const put = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      body: new Uint8Array([0xff, 0xd8, 0xff]),
    });
    expect(put.status).toBe(200);
    expect([...substitute.objects.keys()]).toEqual([key]);
  });
});

describe("apagar", () => {
  async function photoWithObjects(name: string) {
    const answer = await register(jpeg(name));
    const photoId = answer.body.photoId as string;
    const base = `photographers/${owner}/jobs/${jobId}/photos/${photoId}/`;
    await storage.write(`${base}original`, new Uint8Array([1]), "image/jpeg");
    await storage.write(
      `${base}preview.jpg`,
      new Uint8Array([2]),
      "image/jpeg",
    );
    return { photoId, base };
  }

  it("apaga original e prévia e depois a linha", async () => {
    const target = await photoWithObjects("a.jpg");
    const kept = await photoWithObjects("b.jpg");
    expect(
      await deletePhoto(db, storage, owner, jobId, target.photoId),
    ).toEqual({ ok: true });
    expect([...substitute.objects.keys()].sort()).toEqual([
      `${kept.base}original`,
      `${kept.base}preview.jpg`,
    ]);
    expect((await photoRows()).map((p) => p.id)).toEqual([kept.photoId]);

    const other = await photographer("outra@example.com");
    expect(await deletePhoto(db, storage, other, jobId, kept.photoId)).toEqual({
      ok: false,
      notFound: true,
    });
    expect(await deletePhoto(db, storage, owner, jobId, "nao-e-uuid")).toEqual({
      ok: false,
      notFound: true,
    });
    expect((await photoRows()).length).toBe(1);
  });

  it("falha do armazenamento mantém a linha", async () => {
    const target = await photoWithObjects("a.jpg");
    substitute.failDeletesContaining(`${target.base}preview.jpg`);
    expect(
      await deletePhoto(db, storage, owner, jobId, target.photoId),
    ).toEqual({ ok: false, storageFailed: true });
    expect((await photoRows()).map((p) => p.id)).toEqual([target.photoId]);
  });
});
