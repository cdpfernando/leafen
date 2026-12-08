import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";

/**
 * The storage of the gates (door 5): an HTTP server that speaks the part of S3 the app uses -
 * `PUT`, `GET`, `HEAD` and `DELETE` of an object, `ListObjectsV2` by prefix and `DeleteObjects` -
 * with path-style addresses, objects in memory, and AWS Signature V4 checked on every request, so a
 * URL past its expiry or a `PUT` with another `Content-Type` than the signed one gets `403` as on R2.
 * Test code only: the app reaches it through `R2_ENDPOINT`.
 */
export type SubstituteOptions = {
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  /** The origins the bucket's CORS allows (door 1). */
  allowedOrigins: string[];
  /** The most keys a ListObjectsV2 page carries; S3's is 1000. */
  pageSize?: number;
  port?: number;
  host?: string;
};

export type StoredObject = {
  body: Buffer;
  contentType: string;
  etag: string;
  lastModified: Date;
};

export type Substitute = {
  url: string;
  objects: Map<string, StoredObject>;
  /** Every deletion of a key containing `text` fails until `clearFaults` (AC 19, AC 34). */
  failDeletesContaining(text: string): void;
  clearFaults(): void;
  close(): Promise<void>;
};

const ALLOWED_METHODS = ["PUT", "GET"];
const ALLOWED_HEADERS = ["content-type"];
const CORS_MAX_AGE = "3600";
const MAX_SKEW_MS = 15 * 60 * 1000;

function rfc3986(text: string): string {
  return encodeURIComponent(text).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function sha256(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function xmlUnescape(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function parseAmzDate(value: string): number | undefined {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(value);
  if (!m) return undefined;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
}

type Signed = {
  credential: string;
  amzDate: string;
  signedHeaders: string[];
  signature: string;
  payloadHash: string;
  expiresSeconds?: number;
};

function readSignature(
  request: IncomingMessage,
  query: Array<[string, string]>,
): Signed | undefined {
  const param = (name: string) => query.find(([k]) => k === name)?.[1];
  if (param("X-Amz-Algorithm") === "AWS4-HMAC-SHA256") {
    const expires = Number(param("X-Amz-Expires"));
    return {
      credential: param("X-Amz-Credential") ?? "",
      amzDate: param("X-Amz-Date") ?? "",
      signedHeaders: (param("X-Amz-SignedHeaders") ?? "").split(";"),
      signature: param("X-Amz-Signature") ?? "",
      payloadHash: param("X-Amz-Content-Sha256") ?? "UNSIGNED-PAYLOAD",
      expiresSeconds: Number.isFinite(expires) ? expires : 0,
    };
  }
  const auth = request.headers.authorization ?? "";
  const m =
    /^AWS4-HMAC-SHA256 Credential=([^,]+),\s*SignedHeaders=([^,]+),\s*Signature=([0-9a-f]+)$/.exec(
      auth,
    );
  if (!m) return undefined;
  return {
    credential: m[1],
    amzDate: String(request.headers["x-amz-date"] ?? ""),
    signedHeaders: m[2].split(";"),
    signature: m[3],
    payloadHash: String(
      request.headers["x-amz-content-sha256"] ?? "UNSIGNED-PAYLOAD",
    ),
  };
}

type Verdict = { ok: true } | { ok: false; code: string; message: string };

function verify(
  options: SubstituteOptions,
  request: IncomingMessage,
  rawPath: string,
  query: Array<[string, string]>,
  body: Buffer,
): Verdict {
  const signed = readSignature(request, query);
  if (!signed)
    return { ok: false, code: "AccessDenied", message: "Unsigned request" };
  const [accessKeyId, date, region, service, terminal] =
    signed.credential.split("/");
  if (accessKeyId !== options.accessKeyId)
    return { ok: false, code: "InvalidAccessKeyId", message: accessKeyId };
  const signedAt = parseAmzDate(signed.amzDate);
  if (signedAt === undefined)
    return { ok: false, code: "AccessDenied", message: "Bad X-Amz-Date" };
  const now = Date.now();
  if (signed.expiresSeconds !== undefined) {
    if (now > signedAt + signed.expiresSeconds * 1000)
      return {
        ok: false,
        code: "AccessDenied",
        message: "Request has expired",
      };
  } else if (Math.abs(now - signedAt) > MAX_SKEW_MS) {
    return { ok: false, code: "RequestTimeTooSkewed", message: "Skewed" };
  }
  if (
    signed.payloadHash !== "UNSIGNED-PAYLOAD" &&
    signed.payloadHash !== sha256(body)
  ) {
    return {
      ok: false,
      code: "XAmzContentSHA256Mismatch",
      message: "Payload hash",
    };
  }

  const canonicalQuery = query
    .filter(([key]) => key !== "X-Amz-Signature")
    .map(([key, value]) => [rfc3986(key), rfc3986(value)] as const)
    .sort(([a, av], [b, bv]) =>
      a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0,
    )
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  const canonicalHeaders = signed.signedHeaders
    .map((name) => {
      const raw = request.headers[name];
      const value = Array.isArray(raw) ? raw.join(",") : (raw ?? "");
      return `${name}:${String(value).trim().replace(/\s+/g, " ")}\n`;
    })
    .join("");
  const canonicalRequest = [
    request.method,
    rawPath,
    canonicalQuery,
    canonicalHeaders,
    signed.signedHeaders.join(";"),
    signed.payloadHash,
  ].join("\n");
  const scope = `${date}/${region}/${service}/${terminal}`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    signed.amzDate,
    scope,
    sha256(canonicalRequest),
  ].join("\n");
  const key = hmac(
    hmac(hmac(hmac(`AWS4${options.secretAccessKey}`, date), region), service),
    terminal,
  );
  const expected = hmac(key, stringToSign).toString("hex");
  const given = Buffer.from(signed.signature, "hex");
  const wanted = Buffer.from(expected, "hex");
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted))
    return {
      ok: false,
      code: "SignatureDoesNotMatch",
      message: "Signature does not match",
    };
  return { ok: true };
}

function parseQuery(raw: string): Array<[string, string]> {
  if (!raw) return [];
  return raw
    .split("&")
    .filter(Boolean)
    .map((pair) => {
      const at = pair.indexOf("=");
      const key = at < 0 ? pair : pair.slice(0, at);
      const value = at < 0 ? "" : pair.slice(at + 1);
      const decode = (s: string) => decodeURIComponent(s.replace(/\+/g, "%20"));
      return [decode(key), decode(value)];
    });
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

export async function startS3Substitute(
  options: SubstituteOptions,
): Promise<Substitute> {
  const objects = new Map<string, StoredObject>();
  const failing = new Set<string>();
  const pageSize = options.pageSize ?? 1000;
  const fails = (key: string) =>
    [...failing].some((text) => key.includes(text));

  function cors(request: IncomingMessage, response: ServerResponse): boolean {
    const origin = request.headers.origin;
    if (!origin || !options.allowedOrigins.includes(origin)) return false;
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Access-Control-Expose-Headers", "ETag");
    response.setHeader("Vary", "Origin");
    return true;
  }

  function send(
    response: ServerResponse,
    status: number,
    body = "",
    type = "application/xml",
  ) {
    response.statusCode = status;
    if (body) response.setHeader("Content-Type", type);
    response.end(body);
  }

  function error(
    response: ServerResponse,
    status: number,
    code: string,
    message: string,
  ) {
    send(
      response,
      status,
      `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>${xmlEscape(message)}</Message></Error>`,
    );
  }

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const url = request.url ?? "/";
    const q = url.indexOf("?");
    const rawPath = q < 0 ? url : url.slice(0, q);
    const query = parseQuery(q < 0 ? "" : url.slice(q + 1));

    if (rawPath === "/__health") return send(response, 200, "ok", "text/plain");
    if (rawPath === "/__control/fail-delete" && request.method === "POST") {
      failing.add((await readBody(request)).toString("utf8"));
      return send(response, 204);
    }
    if (rawPath === "/__control/clear-faults" && request.method === "POST") {
      failing.clear();
      return send(response, 204);
    }

    if (request.method === "OPTIONS") {
      const origin = request.headers.origin ?? "";
      const method = String(
        request.headers["access-control-request-method"] ?? "",
      );
      const headers = String(
        request.headers["access-control-request-headers"] ?? "",
      )
        .split(",")
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);
      const allowed =
        options.allowedOrigins.includes(origin) &&
        ALLOWED_METHODS.includes(method) &&
        headers.every((h) => ALLOWED_HEADERS.includes(h));
      if (!allowed) return error(response, 403, "AccessDenied", "CORS");
      response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader(
        "Access-Control-Allow-Methods",
        ALLOWED_METHODS.join(", "),
      );
      if (headers.length > 0)
        response.setHeader("Access-Control-Allow-Headers", headers.join(", "));
      response.setHeader("Access-Control-Max-Age", CORS_MAX_AGE);
      response.setHeader("Vary", "Origin");
      return send(response, 200);
    }

    cors(request, response);
    const body = await readBody(request);
    const segments = rawPath.split("/").slice(1);
    const bucket = decodeURIComponent(segments[0] ?? "");
    const key = segments.slice(1).map(decodeURIComponent).join("/");

    const verdict = verify(options, request, rawPath, query, body);
    if (!verdict.ok) return error(response, 403, verdict.code, verdict.message);
    if (bucket !== options.bucket)
      return error(response, 404, "NoSuchBucket", bucket);

    const param = (name: string) => query.find(([k]) => k === name)?.[1];

    if (!key) {
      if (request.method === "GET" && param("list-type") === "2") {
        const prefix = param("prefix") ?? "";
        const after = param("continuation-token")
          ? Buffer.from(
              param("continuation-token") as string,
              "base64url",
            ).toString("utf8")
          : "";
        const max = Math.min(Number(param("max-keys") ?? pageSize), pageSize);
        const keys = [...objects.keys()]
          .filter((k) => k.startsWith(prefix) && k > after)
          .sort();
        const page = keys.slice(0, max);
        const truncated = keys.length > page.length;
        const next = truncated
          ? `<NextContinuationToken>${Buffer.from(page[page.length - 1]).toString("base64url")}</NextContinuationToken>`
          : "";
        const contents = page
          .map((k) => {
            const object = objects.get(k) as StoredObject;
            return `<Contents><Key>${xmlEscape(k)}</Key><Size>${object.body.length}</Size><ETag>${object.etag}</ETag><LastModified>${object.lastModified.toISOString()}</LastModified><StorageClass>STANDARD</StorageClass></Contents>`;
          })
          .join("");
        return send(
          response,
          200,
          `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>${bucket}</Name><Prefix>${xmlEscape(prefix)}</Prefix><KeyCount>${page.length}</KeyCount><MaxKeys>${max}</MaxKeys><IsTruncated>${truncated}</IsTruncated>${next}${contents}</ListBucketResult>`,
        );
      }
      if (request.method === "POST" && query.some(([k]) => k === "delete")) {
        const keys = [
          ...body.toString("utf8").matchAll(/<Key>([\s\S]*?)<\/Key>/g),
        ].map((m) => xmlUnescape(m[1]));
        const deleted: string[] = [];
        const errors: string[] = [];
        for (const k of keys) {
          if (fails(k)) {
            errors.push(
              `<Error><Key>${xmlEscape(k)}</Key><Code>InternalError</Code><Message>injected</Message></Error>`,
            );
          } else {
            objects.delete(k);
            deleted.push(`<Deleted><Key>${xmlEscape(k)}</Key></Deleted>`);
          }
        }
        return send(
          response,
          200,
          `<?xml version="1.0" encoding="UTF-8"?><DeleteResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">${deleted.join("")}${errors.join("")}</DeleteResult>`,
        );
      }
      return error(response, 501, "NotImplemented", "bucket operation");
    }

    switch (request.method) {
      case "PUT": {
        const etag = `"${createHash("md5").update(body).digest("hex")}"`;
        objects.set(key, {
          body,
          contentType: String(
            request.headers["content-type"] ?? "application/octet-stream",
          ),
          etag,
          lastModified: new Date(),
        });
        response.setHeader("ETag", etag);
        return send(response, 200);
      }
      case "GET":
      case "HEAD": {
        const object = objects.get(key);
        if (!object) {
          if (request.method === "HEAD") return send(response, 404);
          return error(response, 404, "NoSuchKey", key);
        }
        response.statusCode = 200;
        response.setHeader("Content-Type", object.contentType);
        response.setHeader("Content-Length", object.body.length);
        response.setHeader("ETag", object.etag);
        response.setHeader("Last-Modified", object.lastModified.toUTCString());
        return response.end(request.method === "GET" ? object.body : undefined);
      }
      case "DELETE":
        if (fails(key)) return error(response, 500, "InternalError", key);
        objects.delete(key);
        return send(response, 204);
      default:
        return error(response, 405, "MethodNotAllowed", String(request.method));
    }
  }

  const server: Server = createServer((request, response) => {
    handle(request, response).catch((e: unknown) => {
      if (!response.headersSent)
        error(response, 500, "InternalError", String(e));
      else response.end();
    });
  });
  await new Promise<void>((resolve) =>
    server.listen(options.port ?? 0, options.host ?? "127.0.0.1", resolve),
  );
  const address = server.address() as AddressInfo;
  return {
    url: `http://${options.host ?? "127.0.0.1"}:${address.port}`,
    objects,
    failDeletesContaining: (text) => failing.add(text),
    clearFaults: () => failing.clear(),
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((e) => (e ? reject(e) : resolve())),
      ),
  };
}
