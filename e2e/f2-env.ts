/** The e2e database and app (door 8): PGlite served by socket, migrated, then `next start`. */
export const APP_PORT = 3100;
export const DB_PORT = 54329;
export const DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${DB_PORT}/postgres`;
/** Test-only: the e2e server seals sessions with this, so the tests can mint cookies. */
export const SESSION_SECRET = "e2e-session-secret-0123456789-abcdef";

/** One invite per sign-up or reset the suites perform; the database starts empty every run. */
export const INVITE_CODES = {
  "cadastro-campos@example.com": "CAMPOS000001",
  "cadastro-valido@example.com": "VALIDO000001",
  "cadastro-recusa@example.com": "RECUSA000001",
  "cadastro-curta@example.com": "CURTA0000001",
  "cadastro-tela@example.com": "TELAS0000001",
  "redefinir@example.com": "REDEF0000001",
  "redefinir-tela@example.com": "REDEFT000001",
} as const;

export const INVITES = Object.entries(INVITE_CODES)
  .map(([email, code]) => `${email}:${code}`)
  .join(",");
