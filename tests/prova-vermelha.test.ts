import { expect, it } from "vitest";

// Prova da fatia Gates (C15): este PR fica aberto e bloqueado porque o gate vitest falha.
it("falha de propósito para provar que o gates bloqueia o merge", () => {
  expect(1).toBe(2);
});
