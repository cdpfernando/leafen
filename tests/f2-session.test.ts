import { sealData } from "iron-session";
import { describe, expect, it } from "vitest";
import { type AccountContext, signUp } from "../lib/account.ts";
import { Attempts } from "../lib/attempts.ts";
import {
  loadSession,
  SESSION_MAX_AGE,
  sealSession,
  sessionCookieOptions,
  sessionSecretProblem,
  unsealSession,
} from "../lib/session.ts";
import { freshDb } from "./f2-db.ts";

const SECRET = "s".repeat(32);

describe("sessão", () => {
  it("só vale o cookie que abre com a versão atual de uma conta que existe", async () => {
    const { db, client } = await freshDb();
    const context: AccountContext = {
      db,
      attempts: new Attempts(),
      invites: "ana@example.com:ANA000000000",
      ip: "203.0.113.7",
    };
    const ana = await signUp(context, {
      businessName: "Ana",
      email: "ana@example.com",
      code: "ANA000000000",
      password: "senha-da-ana-1",
    });
    if (!ana.ok) throw new Error("setup");
    const current = await sealSession(ana, SECRET);

    expect(await loadSession(db, current, SECRET)).toEqual({
      photographerId: ana.photographerId,
      sessionVersion: 1,
    });
    expect(await loadSession(db, undefined, SECRET)).toBeUndefined();
    expect(await loadSession(db, "lixo", SECRET)).toBeUndefined();
    expect(await loadSession(db, current, "o".repeat(32))).toBeUndefined();
    expect(
      await loadSession(
        db,
        await sealData({ photographerId: "x" }, { password: SECRET }),
        SECRET,
      ),
    ).toBeUndefined();

    await client.query("update photographer set session_version = 2");
    expect(await loadSession(db, current, SECRET)).toBeUndefined();
    const next = await sealSession(
      { photographerId: ana.photographerId, sessionVersion: 2 },
      SECRET,
    );
    expect(await loadSession(db, next, SECRET)).toBeDefined();

    await client.query("delete from photographer");
    expect(await loadSession(db, next, SECRET)).toBeUndefined();
  });

  it("o cookie é HttpOnly, Lax, Path=/, 30 dias e Secure fora de localhost", async () => {
    expect(SESSION_MAX_AGE).toBe(2_592_000);
    expect(sessionCookieOptions("leafen.up.railway.app")).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: 2_592_000,
    });
    for (const host of [
      "localhost:3000",
      "127.0.0.1:3100",
      "localhost",
      "[::1]:3000",
    ]) {
      expect(sessionCookieOptions(host).secure, host).toBe(false);
    }
    expect(sessionCookieOptions("localhost.evil.com").secure).toBe(true);
    const sealed = await sealSession(
      { photographerId: "id-1", sessionVersion: 3 },
      SECRET,
    );
    expect(sealed).not.toContain("id-1");
    expect(await unsealSession(sealed, SECRET)).toEqual({
      photographerId: "id-1",
      sessionVersion: 3,
    });
  });

  it("SESSION_SECRET ausente ou curta é recusada com o nome da variável", () => {
    expect(sessionSecretProblem(undefined)).toMatch(/SESSION_SECRET/);
    expect(sessionSecretProblem("")).toMatch(/SESSION_SECRET/);
    expect(sessionSecretProblem("x".repeat(31))).toMatch(/SESSION_SECRET/);
    expect(sessionSecretProblem("x".repeat(32))).toBeUndefined();
  });
});
