import { describe, expect, it } from "vitest";
import { hasInvites, inviteHash, isInvited } from "../lib/invites.ts";

const INVITES = "ana@example.com:K7P2QX9MWT4R, bia@example.com:ABC123";

describe("INVITES", () => {
  it("e-mail fora da lista é recusado", () => {
    expect(isInvited(INVITES, "cris@example.com", "K7P2QX9MWT4R")).toBe(false);
  });

  it("código errado para um e-mail da lista é recusado", () => {
    expect(isInvited(INVITES, "ana@example.com", "K7P2QX9MWT4X")).toBe(false);
    expect(isInvited(INVITES, "ana@example.com", "k7p2qx9mwt4r")).toBe(false);
  });

  it("entrada com código de menos de 12 caracteres é ignorada", () => {
    expect(isInvited(INVITES, "bia@example.com", "ABC123")).toBe(false);
    expect(hasInvites("bia@example.com:ABC123")).toBe(false);
    expect(
      isInvited(
        "cris@example.com:ABCDEFGHIJKL",
        "cris@example.com",
        "ABCDEFGHIJKL",
      ),
    ).toBe(true);
    expect(
      isInvited(
        "cris@example.com:ABCDEFGHIJK",
        "cris@example.com",
        "ABCDEFGHIJK",
      ),
    ).toBe(false);
  });

  it("e-mail com maiúsculas e espaço nas pontas é aceito", () => {
    expect(isInvited(INVITES, "ANA@example.com ", "K7P2QX9MWT4R")).toBe(true);
    expect(inviteHash("ANA@example.com ", "K7P2QX9MWT4R")).toBe(
      inviteHash("ana@example.com", "K7P2QX9MWT4R"),
    );
  });

  it("espaços nas pontas de cada entrada são ignorados", () => {
    const raw =
      "  ana@example.com:K7P2QX9MWT4R  ,\n Cris@Example.com:ZZZZ99998888 ";
    expect(isInvited(raw, "ana@example.com", "K7P2QX9MWT4R")).toBe(true);
    expect(isInvited(raw, "cris@example.com", "ZZZZ99998888")).toBe(true);
  });

  it("vazia ou ausente não tem convite", () => {
    expect(hasInvites(undefined)).toBe(false);
    expect(hasInvites("")).toBe(false);
    expect(hasInvites("  ")).toBe(false);
    expect(hasInvites(INVITES)).toBe(true);
    expect(isInvited("", "ana@example.com", "K7P2QX9MWT4R")).toBe(false);
  });
});
