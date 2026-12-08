import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { r2EnvProblem, storageConfig } from "../lib/r2-env.ts";
import { s3Storage } from "../lib/storage.ts";
import type { Substitute } from "../scripts/s3-substitute-lib.ts";
import { TEST_ORIGIN, testStorage } from "./f3-env.ts";

let substitute: Substitute;
let storage: ReturnType<typeof s3Storage>;

beforeAll(async () => {
  ({ substitute, storage } = await testStorage({ pageSize: 2 }));
});
afterAll(() => substitute.close());

describe("substituto", () => {
  it("guarda e devolve um objeto por PUT e GET e HEAD dá o tamanho", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5]);
    await storage.write("a/b/c.bin", bytes, "application/octet-stream");
    expect(await storage.read("a/b/c.bin")).toEqual(bytes);
    expect(await storage.size("a/b/c.bin")).toBe(5);
    expect(await storage.size("a/b/nada.bin")).toBeUndefined();
    expect(await storage.read("a/b/nada.bin")).toBeUndefined();

    // the browser's way: a signed PUT, then a signed GET
    const put = await storage.signUpload("a/b/foto", "image/jpeg");
    const sent = await fetch(put, {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      body: new Uint8Array([0xff, 0xd8, 0xff, 9]),
    });
    expect(sent.status).toBe(200);
    const got = await fetch(await storage.signRead("a/b/foto"));
    expect(got.status).toBe(200);
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(
      new Uint8Array([0xff, 0xd8, 0xff, 9]),
    );
  });

  it("lista por prefixo em mais de uma página e apaga em lote", async () => {
    for (const name of ["1", "2", "3", "4", "5"])
      await storage.write(`lista/x/${name}`, new Uint8Array([1]), "text/plain");
    await storage.write("lista/y/fica", new Uint8Array([1]), "text/plain");
    // pageSize 2: five keys take three pages
    await storage.removePrefix("lista/x/");
    const left = [...substitute.objects.keys()].filter((k) =>
      k.startsWith("lista/"),
    );
    expect(left).toEqual(["lista/y/fica"]);

    await storage.write("um/a", new Uint8Array([1]), "text/plain");
    await storage.write("um/b", new Uint8Array([1]), "text/plain");
    await storage.remove(["um/a", "um/b", "um/nunca-existiu"]);
    expect(substitute.objects.has("um/a")).toBe(false);
    expect(substitute.objects.has("um/b")).toBe(false);
  });

  it("recusa URL vencida e PUT com outro Content-Type com 403", async () => {
    const url = await storage.signUpload("tipo/foto", "image/jpeg");
    const wrong = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "image/png" },
      body: new Uint8Array([1]),
    });
    expect(wrong.status).toBe(403);
    expect(await wrong.text()).toContain("SignatureDoesNotMatch");
    expect(substitute.objects.has("tipo/foto")).toBe(false);

    // signed 3601 s ago, valid for 3600
    const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
    const config = storageConfig({
      R2_ACCOUNT_ID: "teste",
      R2_ACCESS_KEY_ID: "f3-access-key",
      R2_SECRET_ACCESS_KEY: "f3-secret-key",
      R2_BUCKET: "leafen-teste",
      R2_ENDPOINT: substitute.url,
    });
    const client = new S3Client({
      region: "auto",
      endpoint: config.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
    const old = await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: "tipo/velha",
        ContentType: "image/jpeg",
      }),
      { expiresIn: 3600, signingDate: new Date(Date.now() - 3_601_000) },
    );
    const late = await fetch(old, {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      body: new Uint8Array([1]),
    });
    expect(late.status).toBe(403);
    expect(await late.text()).toContain("Request has expired");
    expect(substitute.objects.has("tipo/velha")).toBe(false);

    const unsigned = await fetch(`${substitute.url}/leafen-teste/a/b/c.bin`);
    expect(unsigned.status).toBe(403);
  });

  it("responde o preflight só para a origem configurada", async () => {
    const url = await storage.signUpload("cors/foto", "image/jpeg");
    const preflight = (origin: string) =>
      fetch(url, {
        method: "OPTIONS",
        headers: {
          Origin: origin,
          "Access-Control-Request-Method": "PUT",
          "Access-Control-Request-Headers": "content-type",
        },
      });
    const other = await preflight("https://exemplo.invalid");
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
    const own = await preflight(TEST_ORIGIN);
    expect(own.status).toBe(200);
    expect(own.headers.get("access-control-allow-origin")).toBe(TEST_ORIGIN);
  });
});

describe("fronteira", () => {
  it("sem R2_ENDPOINT assina para a conta do R2 com endereço por caminho", async () => {
    const env = {
      R2_ACCOUNT_ID: "abc123",
      R2_ACCESS_KEY_ID: "id",
      R2_SECRET_ACCESS_KEY: "segredo",
      R2_BUCKET: "leafen-homologacao",
    };
    expect(storageConfig(env).endpoint).toBe(
      "https://abc123.r2.cloudflarestorage.com",
    );
    const url = new URL(
      await s3Storage(storageConfig(env)).signRead("photographers/p/x"),
    );
    expect(url.origin).toBe("https://abc123.r2.cloudflarestorage.com");
    expect(url.pathname).toBe("/leafen-homologacao/photographers/p/x");
    expect(url.searchParams.get("X-Amz-Credential")).toMatch(
      /^id\/\d{8}\/auto\/s3\/aws4_request$/,
    );

    expect(
      storageConfig({ ...env, R2_ENDPOINT: "http://127.0.0.1:9100" }).endpoint,
    ).toBe("http://127.0.0.1:9100");
  });
});

describe("variáveis do R2", () => {
  const full = {
    R2_ACCOUNT_ID: "abc123",
    R2_ACCESS_KEY_ID: "id",
    R2_SECRET_ACCESS_KEY: "segredo",
    R2_BUCKET: "leafen-homologacao",
  };
  const names = Object.keys(full) as Array<keyof typeof full>;

  it("cada uma das quatro ausente ou vazia é nomeada sozinha na mensagem", () => {
    expect(r2EnvProblem(full)).toBeUndefined();
    for (const name of names) {
      for (const value of [undefined, ""]) {
        const env: Record<string, string | undefined> = { ...full };
        if (value === undefined) delete env[name];
        else env[name] = value;
        const message = r2EnvProblem(env);
        expect(message, `${name} ${String(value)}`).toContain(name);
        for (const other of names.filter((n) => n !== name))
          expect(message, `${name} ${String(value)}`).not.toContain(other);
      }
    }
  });
});
