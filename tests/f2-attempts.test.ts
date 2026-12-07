import { describe, expect, it } from "vitest";
import {
  type AccountContext,
  logIn,
  resetPassword,
  signUp,
} from "../lib/account.ts";
import { Attempts } from "../lib/attempts.ts";
import { MESSAGES } from "../lib/messages.ts";
import { freshDb } from "./f2-db.ts";

const IP = "203.0.113.7";
const INVITES = "ana@example.com:K7P2QX9MWT4R,rui@example.com:RUI000000000";

async function setup() {
  let now = 1_000_000_000;
  const attempts = new Attempts(() => now);
  const { db } = await freshDb();
  const context: AccountContext = { db, attempts, invites: INVITES, ip: IP };
  const created = await signUp(context, {
    businessName: "Estúdio Ana",
    email: "ana@example.com",
    code: "K7P2QX9MWT4R",
    password: "senha-certa-123",
  });
  expect(created.ok).toBe(true);
  return {
    context,
    attempts,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

const wrong = { email: "ana@example.com", password: "senha-errada-99" };
const right = { email: "ana@example.com", password: "senha-certa-123" };

describe("tentativas", () => {
  it("4 falhas e depois a senha certa entram e zeram a contagem", async () => {
    const { context } = await setup();
    for (let i = 0; i < 4; i++) {
      expect(await logIn(context, wrong)).toEqual({
        ok: false,
        formError: MESSAGES.wrongCredentials,
      });
    }
    expect((await logIn(context, right)).ok).toBe(true);
    // without the reset these would be failures 5 to 8, and the right password would be refused
    for (let i = 0; i < 4; i++) await logIn(context, wrong);
    expect((await logIn(context, right)).ok).toBe(true);
  });

  it("a 6ª tentativa é recusada mesmo com a senha certa", async () => {
    const { context } = await setup();
    for (let i = 0; i < 5; i++) {
      expect(await logIn(context, wrong)).toEqual({
        ok: false,
        formError: MESSAGES.wrongCredentials,
      });
    }
    expect(await logIn(context, right)).toEqual({
      ok: false,
      formError: MESSAGES.tooManyAttempts,
    });
    expect(await logIn(context, wrong)).toEqual({
      ok: false,
      formError: MESSAGES.tooManyAttempts,
    });
  });

  it("outro e-mail do mesmo IP não é bloqueado", async () => {
    const { context } = await setup();
    for (let i = 0; i < 5; i++) await logIn(context, wrong);
    expect(
      await logIn(context, {
        email: "rui@example.com",
        password: "qualquer-uma-1",
      }),
    ).toEqual({
      ok: false,
      formError: MESSAGES.wrongCredentials,
    });
    expect((await logIn({ ...context, ip: "198.51.100.1" }, right)).ok).toBe(
      true,
    );
  });

  it("uma falha de mais de 15 minutos não conta", async () => {
    const { context, advance } = await setup();
    await logIn(context, wrong);
    advance(60_000);
    for (let i = 0; i < 4; i++) await logIn(context, wrong);
    advance(15 * 60 * 1000 - 30_000);
    // the first failure is now older than 15 minutes: four remain, so the 6th attempt is checked
    expect((await logIn(context, right)).ok).toBe(true);
  });
});

describe("tentativas no cadastro e na redefinição", () => {
  it("convite inválido conta como falha e bloqueia o par", async () => {
    const { context } = await setup();
    const badSignUp = {
      businessName: "Rui",
      email: "rui@example.com",
      code: "ERRADO000000",
      password: "senha-boa-123",
    };
    for (let i = 0; i < 3; i++)
      expect((await signUp(context, badSignUp)).ok).toBe(false);
    const badReset = {
      email: "rui@example.com",
      code: "ERRADO000000",
      password: "senha-boa-123",
    };
    for (let i = 0; i < 2; i++)
      expect(await resetPassword(context, badReset)).toEqual({
        ok: false,
        formError: MESSAGES.invalidInvite,
      });
    // five failures across the two routes: the right invite is refused unread
    expect(
      await signUp(context, { ...badSignUp, code: "RUI000000000" }),
    ).toEqual({ ok: false, formError: MESSAGES.tooManyAttempts });
    expect(
      await resetPassword(context, { ...badReset, code: "RUI000000000" }),
    ).toEqual({ ok: false, formError: MESSAGES.tooManyAttempts });
  });
});
