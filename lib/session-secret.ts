export const SESSION_SECRET_MIN = 32;

/** What `next start` prints when it refuses to serve (AC 28); undefined when the value is usable. */
export function sessionSecretProblem(
  value: string | undefined,
): string | undefined {
  if (!value) {
    return "SESSION_SECRET não está definida: defina um segredo de 32 caracteres ou mais.";
  }
  if (value.length < SESSION_SECRET_MIN) {
    return `SESSION_SECRET tem ${value.length} caracteres: use 32 ou mais.`;
  }
  return undefined;
}
