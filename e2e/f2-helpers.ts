import type { Browser, BrowserContext, Page } from "@playwright/test";
import argon2 from "argon2";
import pg from "pg";
import { sealSession } from "../lib/session.ts";
import { APP_PORT, DATABASE_URL, SESSION_SECRET } from "./f2-env.ts";

export const BASE_URL = `http://127.0.0.1:${APP_PORT}`;

/** One query against the e2e database, on a connection of its own. */
export async function query<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}

let counter = 0;
/** An e-mail no other test uses, so suites running side by side never share an account. */
export function uniqueEmail(tag: string): string {
  counter += 1;
  return `${tag}-${process.pid}-${Date.now()}-${counter}@example.com`;
}

export type Account = {
  id: string;
  email: string;
  password: string;
  businessName: string;
};

/** An account written straight to the database, for tests whose subject is not the sign-up. */
export async function createAccount(
  tag: string,
  options: { businessName?: string; password?: string } = {},
): Promise<Account> {
  const email = uniqueEmail(tag);
  const password = options.password ?? "senha-do-teste-1";
  const businessName = options.businessName ?? `Estúdio ${tag}`;
  const [row] = await query<{ id: string }>(
    "insert into photographer (email, password_hash, business_name) values ($1, $2, $3) returning id",
    [email, await argon2.hash(password), businessName],
  );
  return { id: row.id, email, password, businessName };
}

/** A logged-in browser context for `account`, as the app seals it. */
export async function logInAs(
  context: BrowserContext,
  account: { id: string },
  sessionVersion = 1,
): Promise<void> {
  await context.addCookies([
    {
      name: "leafen_session",
      value: await sealSession(
        { photographerId: account.id, sessionVersion },
        SESSION_SECRET,
      ),
      url: BASE_URL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

export async function sessionCookie(context: BrowserContext) {
  return (await context.cookies(BASE_URL)).find(
    (c) => c.name === "leafen_session",
  );
}

/** Waits for the POST a form submit sends, and returns its response. */
export function nextPost(page: Page, path: string) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === path,
  );
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * A real PNG (a 1x1 image) padded with a trailing chunk to `size` bytes: browsers draw it, and the
 * server sees the PNG signature.
 */
export function pngOfSize(
  size: number,
  colour: [number, number, number] = [184, 93, 59],
): Buffer {
  const base = onePixelPng(colour);
  if (size < base.length + 12) throw new Error(`too small: ${size}`);
  const padding = size - base.length - 12;
  const iend = base.subarray(base.length - 12);
  const body = base.subarray(0, base.length - 12);
  const chunk = Buffer.alloc(12 + padding);
  chunk.writeUInt32BE(padding, 0);
  chunk.write("leAf", 4, "latin1");
  chunk.fill(0x61, 8, 8 + padding);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + padding)), 8 + padding);
  const png = Buffer.concat([body, chunk, iend]);
  if (png.length !== size || !PNG_SIGNATURE.every((b, i) => png[i] === b))
    throw new Error("png");
  return png;
}

function onePixelPng([r, g, b]: [number, number, number]): Buffer {
  const signature = Buffer.from(PNG_SIGNATURE);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.from([0, r, g, b]);
  // zlib stored block: no compression, so no zlib dependency
  const adler = adler32(raw);
  const idat = Buffer.concat([
    Buffer.from([0x78, 0x01, 0x01, raw.length, 0x00, ~raw.length & 0xff, 0xff]),
    raw,
    Buffer.from([
      (adler >>> 24) & 0xff,
      (adler >>> 16) & 0xff,
      (adler >>> 8) & 0xff,
      adler & 0xff,
    ]),
  ]);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, "latin1");
  data.copy(chunk, 8);
  chunk.writeUInt32BE(
    crc32(chunk.subarray(4, 8 + data.length)),
    8 + data.length,
  );
  return chunk;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (const byte of bytes) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/** JPEG bytes: the JFIF signature, then filler. */
export function jpegOfSize(size: number): Buffer {
  const bytes = Buffer.alloc(size, 0x11);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes;
}

/**
 * A page with JavaScript off: the form posts as plain HTML, so the Server Action answers with the
 * HTTP status itself (303 and `Location`) instead of the RSC reply a script-driven submit gets.
 */
export async function pageWithoutScripts(
  browser: Browser,
  account?: { id: string },
) {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: BASE_URL,
  });
  if (account) await logInAs(context, account);
  return { context, page: await context.newPage() };
}

/** The path of a response's `Location`, relative or absolute. */
export function locationPath(response: {
  headers(): Record<string, string>;
}): string {
  return new URL(response.headers().location, BASE_URL).pathname;
}
