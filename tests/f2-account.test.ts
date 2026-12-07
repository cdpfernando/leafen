import argon2 from "argon2";
import { describe, expect, it } from "vitest";
import {
  type AccountContext,
  changePassword,
  logIn,
  resetPassword,
  signUp,
} from "../lib/account.ts";
import { Attempts } from "../lib/attempts.ts";
import { inviteHash } from "../lib/invites.ts";
import { freshDb, rows } from "./f2-db.ts";

const INVITES = [
  "ana@example.com:K7P2QX9MWT4R",
  "ana@example.com:NOVOCODIGO01",
  "ana@example.com:NOVOCODIGO02",
  "bia@example.com:BIA000000000",
  "rui@example.com:RUI000000000",
].join(",");

type Account = {
  id: string;
  email: string;
  password_hash: string;
  business_name: string;
  session_version: number;
};

async function setup() {
  const { db, client } = await freshDb();
  const context: AccountContext = {
    db,
    attempts: new Attempts(),
    invites: INVITES,
    ip: "203.0.113.7",
  };
  const accounts = () =>
    rows<Account>(client, "select * from photographer order by email");
  const consumed = () =>
    rows<{ code_hash: string; photographer_id: string }>(
      client,
      "select code_hash, photographer_id from consumed_invite",
    );
  return { db, client, context, accounts, consumed };
}

const ana = {
  businessName: "Estúdio Ana",
  email: "ana@example.com",
  code: "K7P2QX9MWT4R",
  password: "senha-da-ana-1",
};

describe("cadastro", () => {
  it("convite inválido não grava nada", async () => {
    const { context, accounts, consumed } = await setup();
    for (const attempt of [
      { ...ana, email: "cris@example.com" },
      { ...ana, code: "K7P2QX9MWT4X" },
    ]) {
      expect(await signUp(context, attempt)).toEqual({
        ok: false,
        formError: "E-mail ou código de convite inválido.",
      });
    }
    expect(await accounts()).toEqual([]);
    expect(await consumed()).toEqual([]);
  });

  it("convite válido cria a conta com e-mail normalizado, argon2id, versão 1 e o convite consumido", async () => {
    const { context, accounts, consumed } = await setup();
    const outcome = await signUp(context, {
      ...ana,
      businessName: "  Estúdio Ana  ",
      email: " ANA@Example.com ",
    });
    const [account] = await accounts();
    expect(outcome).toEqual({
      ok: true,
      photographerId: account.id,
      sessionVersion: 1,
    });
    expect(account.email).toBe("ana@example.com");
    expect(account.business_name).toBe("Estúdio Ana");
    expect(account.session_version).toBe(1);
    expect(account.password_hash.startsWith("$argon2id$")).toBe(true);
    expect(await argon2.verify(account.password_hash, ana.password)).toBe(true);
    expect(await consumed()).toEqual([
      {
        code_hash: inviteHash("ana@example.com", "K7P2QX9MWT4R"),
        photographer_id: account.id,
      },
    ]);
  });

  it("e-mail que já tem conta não grava nada", async () => {
    const { context, accounts, consumed } = await setup();
    expect((await signUp(context, ana)).ok).toBe(true);
    const before = await accounts();
    expect(
      await signUp(context, {
        ...ana,
        businessName: "Outro",
        code: "NOVOCODIGO01",
        password: "outra-senha-99",
      }),
    ).toEqual({
      ok: false,
      formError: "Este e-mail já tem conta. Entre ou redefina a senha.",
    });
    expect(await accounts()).toEqual(before);
    expect(await consumed()).toHaveLength(1);
  });

  it("dois cadastros simultâneos do mesmo e-mail deixam uma conta só", async () => {
    const { context, accounts, consumed } = await setup();
    const results = await Promise.all([
      signUp(context, ana),
      signUp(context, { ...ana, code: "NOVOCODIGO01", businessName: "Ana 2" }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([
      {
        ok: false,
        formError: "Este e-mail já tem conta. Entre ou redefina a senha.",
      },
    ]);
    expect(await accounts()).toHaveLength(1);
    expect(await consumed()).toHaveLength(1);
  });

  it("limites da senha e do nome comercial", async () => {
    const cases: Array<{
      field: "password" | "businessName";
      value: string;
      error?: string;
    }> = [
      {
        field: "password",
        value: "a".repeat(9),
        error: "Pelo menos 10 caracteres.",
      },
      { field: "password", value: "a".repeat(10) },
      { field: "password", value: "a".repeat(128) },
      {
        field: "password",
        value: "a".repeat(129),
        error: "Use no máximo 128 caracteres.",
      },
      {
        field: "businessName",
        value: "   ",
        error: "Informe o nome comercial, com até 80 caracteres.",
      },
      { field: "businessName", value: "n".repeat(80) },
      {
        field: "businessName",
        value: "n".repeat(81),
        error: "Informe o nome comercial, com até 80 caracteres.",
      },
    ];
    expect(cases).toHaveLength(7);
    const { client, context, accounts } = await setup();
    for (const example of cases) {
      await client.exec("delete from photographer");
      const outcome = await signUp(context, {
        ...ana,
        [example.field]: example.value,
      });
      if (example.error) {
        expect(outcome, `${example.field} ${example.value.length}`).toEqual({
          ok: false,
          fieldErrors: { [example.field]: example.error },
        });
        expect(await accounts()).toEqual([]);
      } else {
        expect(outcome.ok, `${example.field} ${example.value.length}`).toBe(
          true,
        );
        expect(await accounts()).toHaveLength(1);
      }
    }
  });
});

describe("convite consumido", () => {
  it("é recusado no cadastro e na redefinição", async () => {
    const { context, accounts, consumed } = await setup();
    expect((await signUp(context, ana)).ok).toBe(true);
    expect(
      (
        await resetPassword(context, {
          ...ana,
          code: "NOVOCODIGO01",
          password: "senha-nova-01",
        })
      ).ok,
    ).toBe(true);
    const before = await accounts();

    // the e-mail has an account too, and the consumed pair wins: same refusal as an unknown pair
    expect(await signUp(context, { ...ana, email: "ana@example.com" })).toEqual(
      {
        ok: false,
        formError: "E-mail ou código de convite inválido.",
      },
    );
    expect(
      await resetPassword(context, {
        ...ana,
        code: "NOVOCODIGO01",
        password: "senha-nova-02",
      }),
    ).toEqual({
      ok: false,
      formError: "E-mail ou código de convite inválido.",
    });
    expect(await accounts()).toEqual(before);
    expect(await consumed()).toHaveLength(2);
  });
});

describe("entrar", () => {
  it("e-mail com maiúsculas e espaços e a senha certa entram", async () => {
    const { context, accounts } = await setup();
    await signUp(context, ana);
    const [account] = await accounts();
    expect(
      await logIn(context, {
        email: "  ANA@EXAMPLE.COM ",
        password: ana.password,
      }),
    ).toEqual({ ok: true, photographerId: account.id, sessionVersion: 1 });
  });

  it("e-mail sem conta e senha errada dão a mesma recusa", async () => {
    const { context } = await setup();
    await signUp(context, ana);
    const noAccount = await logIn(context, {
      email: "cris@example.com",
      password: ana.password,
    });
    const wrongPassword = await logIn(context, {
      email: "ana@example.com",
      password: "senha-errada-1",
    });
    expect(noAccount).toEqual({
      ok: false,
      formError: "E-mail ou senha incorretos.",
    });
    expect(wrongPassword).toEqual(noAccount);
  });
});

describe("redefinir", () => {
  it("troca o hash, soma 1 à versão e consome o par", async () => {
    const { context, accounts, consumed } = await setup();
    await signUp(context, ana);
    const [before] = await accounts();
    const outcome = await resetPassword(context, {
      email: "Ana@Example.com",
      code: "NOVOCODIGO01",
      password: "senha-nova-123",
    });
    const [after] = await accounts();
    expect(outcome).toEqual({
      ok: true,
      photographerId: before.id,
      sessionVersion: 2,
    });
    expect(after.session_version).toBe(2);
    expect(after.password_hash).not.toBe(before.password_hash);
    expect(after.password_hash.startsWith("$argon2id$")).toBe(true);
    expect(await argon2.verify(after.password_hash, "senha-nova-123")).toBe(
      true,
    );
    expect((await consumed()).map((row) => row.code_hash).sort()).toEqual(
      [
        inviteHash("ana@example.com", "K7P2QX9MWT4R"),
        inviteHash("ana@example.com", "NOVOCODIGO01"),
      ].sort(),
    );
    expect(
      (await logIn(context, { email: ana.email, password: ana.password })).ok,
    ).toBe(false);
    expect(
      (await logIn(context, { email: ana.email, password: "senha-nova-123" }))
        .ok,
    ).toBe(true);
  });

  it("e-mail sem conta não grava nada", async () => {
    const { context, accounts, consumed } = await setup();
    expect(
      await resetPassword(context, {
        email: "bia@example.com",
        code: "BIA000000000",
        password: "senha-nova-123",
      }),
    ).toEqual({
      ok: false,
      formError: "Este e-mail ainda não tem conta. Faça o cadastro.",
    });
    expect(await accounts()).toEqual([]);
    expect(await consumed()).toEqual([]);
  });

  it("senha fora de 10 a 128 não grava nada", async () => {
    const { context, accounts, consumed } = await setup();
    await signUp(context, ana);
    const before = await accounts();
    for (const [password, error] of [
      ["a".repeat(9), "Pelo menos 10 caracteres."],
      ["a".repeat(129), "Use no máximo 128 caracteres."],
    ]) {
      expect(
        await resetPassword(context, {
          email: ana.email,
          code: "NOVOCODIGO01",
          password,
        }),
      ).toEqual({ ok: false, fieldErrors: { password: error } });
    }
    expect(await accounts()).toEqual(before);
    expect(await consumed()).toHaveLength(1);
  });
});

describe("trocar a senha", () => {
  it("com a senha atual certa troca o hash e soma 1 à versão", async () => {
    const { db, context, accounts } = await setup();
    await signUp(context, ana);
    const [before] = await accounts();
    expect(
      await changePassword(db, before.id, {
        currentPassword: ana.password,
        newPassword: "b".repeat(10),
      }),
    ).toEqual({ ok: true, photographerId: before.id, sessionVersion: 2 });
    const [after] = await accounts();
    expect(after.session_version).toBe(2);
    expect(after.password_hash.startsWith("$argon2id$")).toBe(true);
    expect(await argon2.verify(after.password_hash, "b".repeat(10))).toBe(true);
  });

  it("senha atual errada não muda nada", async () => {
    const { db, context, accounts } = await setup();
    await signUp(context, ana);
    const before = await accounts();
    expect(
      await changePassword(db, before[0].id, {
        currentPassword: "nao-e-a-senha",
        newPassword: "senha-nova-123",
      }),
    ).toEqual({ ok: false, formError: "Senha atual incorreta." });
    expect(await accounts()).toEqual(before);
  });

  it("nova senha fora de 10 a 128 não muda nada", async () => {
    const { db, context, accounts } = await setup();
    await signUp(context, ana);
    const before = await accounts();
    for (const [newPassword, error] of [
      ["a".repeat(9), "Pelo menos 10 caracteres."],
      ["a".repeat(129), "Use no máximo 128 caracteres."],
    ]) {
      expect(
        await changePassword(db, before[0].id, {
          currentPassword: ana.password,
          newPassword,
        }),
      ).toEqual({ ok: false, fieldErrors: { newPassword: error } });
    }
    expect(await accounts()).toEqual(before);
  });
});
