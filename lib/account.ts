import argon2 from "argon2";
import { eq, sql } from "drizzle-orm";
import { type Attempts, attemptKey } from "./attempts.ts";
import type { Db } from "./db/client.ts";
import { consumedInvite, photographer } from "./db/schema.ts";
import { inviteHash, isInvited, normalizeEmail } from "./invites.ts";
import { MESSAGES } from "./messages.ts";
import { businessNameError, passwordError } from "./validation.ts";

export type Field =
  | "businessName"
  | "email"
  | "code"
  | "password"
  | "currentPassword"
  | "newPassword";

export type FieldErrors = Partial<Record<Field, string>>;

export type Refusal = {
  ok: false;
  formError?: string;
  fieldErrors?: FieldErrors;
};
export type SessionGrant = {
  ok: true;
  photographerId: string;
  sessionVersion: number;
};
export type Outcome = SessionGrant | Refusal;

/** What sign-up, login and reset read besides the form. */
export type AccountContext = {
  db: Db;
  attempts: Attempts;
  invites: string | undefined;
  ip: string;
};

// argon2.verify against a real hash when the e-mail has no account, so both refusals cost the same.
let decoyHash: Promise<string> | undefined;
function decoy(): Promise<string> {
  decoyHash ??= argon2.hash("leafen-decoy-password");
  return decoyHash;
}

function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

function refuse(formError: string): Refusal {
  return { ok: false, formError };
}

class Rollback extends Error {
  readonly refusal: Refusal;
  constructor(refusal: Refusal) {
    super(refusal.formError);
    this.refusal = refusal;
  }
}

async function isConsumed(db: Db, codeHash: string): Promise<boolean> {
  const rows = await db
    .select({ codeHash: consumedInvite.codeHash })
    .from(consumedInvite)
    .where(eq(consumedInvite.codeHash, codeHash));
  return rows.length > 0;
}

/** Records the pair or rolls the transaction back: a pair works once (AD-036). */
async function consume(
  tx: Db,
  codeHash: string,
  photographerId: string,
): Promise<void> {
  const consumed = await tx
    .insert(consumedInvite)
    .values({ codeHash, photographerId })
    .onConflictDoNothing()
    .returning({ codeHash: consumedInvite.codeHash });
  if (consumed.length === 0) throw new Rollback(refuse(MESSAGES.invalidInvite));
}

async function inTransaction<T extends Outcome>(
  db: Db,
  work: (tx: Db) => Promise<T>,
): Promise<T | Refusal> {
  try {
    return await db.transaction((tx) => work(tx as unknown as Db));
  } catch (error) {
    if (error instanceof Rollback) return error.refusal;
    throw error;
  }
}

/**
 * Checks the invite pair: blocked pairs are refused before anything is read, and a pair that is
 * not in `INVITES` or was already consumed counts as a failed attempt.
 */
async function checkInvite(
  context: AccountContext,
  email: string,
  code: string,
): Promise<Refusal | { ok: true; codeHash: string }> {
  const key = attemptKey(context.ip, email);
  if (!isInvited(context.invites, email, code)) {
    context.attempts.recordFailure(key);
    return refuse(MESSAGES.invalidInvite);
  }
  const codeHash = inviteHash(email, code);
  if (await isConsumed(context.db, codeHash)) {
    context.attempts.recordFailure(key);
    return refuse(MESSAGES.invalidInvite);
  }
  return { ok: true, codeHash };
}

export async function signUp(
  context: AccountContext,
  input: {
    businessName: string;
    email: string;
    code: string;
    password: string;
  },
): Promise<Outcome> {
  const key = attemptKey(context.ip, input.email);
  if (context.attempts.isBlocked(key)) return refuse(MESSAGES.tooManyAttempts);

  const fieldErrors: FieldErrors = {};
  const nameError = businessNameError(input.businessName);
  if (nameError) fieldErrors.businessName = nameError;
  const passwordProblem = passwordError(input.password);
  if (passwordProblem) fieldErrors.password = passwordProblem;
  if (nameError || passwordProblem) return { ok: false, fieldErrors };

  const invite = await checkInvite(context, input.email, input.code);
  if (!invite.ok) return invite;

  const passwordHash = await hashPassword(input.password);
  const outcome = await inTransaction(context.db, async (tx) => {
    // ON CONFLICT DO NOTHING waits for a concurrent sign-up of the same e-mail to commit (AC 15).
    const created = await tx
      .insert(photographer)
      .values({
        email: normalizeEmail(input.email),
        passwordHash,
        businessName: input.businessName.trim(),
      })
      .onConflictDoNothing({ target: photographer.email })
      .returning({
        id: photographer.id,
        sessionVersion: photographer.sessionVersion,
      });
    const account = created[0];
    if (!account) throw new Rollback(refuse(MESSAGES.emailTaken));
    await consume(tx, invite.codeHash, account.id);
    return {
      ok: true as const,
      photographerId: account.id,
      sessionVersion: account.sessionVersion,
    };
  });
  if (outcome.ok) context.attempts.reset(key);
  return outcome;
}

export async function logIn(
  context: Omit<AccountContext, "invites">,
  input: { email: string; password: string },
): Promise<Outcome> {
  const key = attemptKey(context.ip, input.email);
  if (context.attempts.isBlocked(key)) return refuse(MESSAGES.tooManyAttempts);

  const rows = await context.db
    .select({
      id: photographer.id,
      passwordHash: photographer.passwordHash,
      sessionVersion: photographer.sessionVersion,
    })
    .from(photographer)
    .where(eq(photographer.email, normalizeEmail(input.email)));
  const account = rows[0];
  const matches = await argon2.verify(
    account?.passwordHash ?? (await decoy()),
    input.password,
  );
  if (!account || !matches) {
    context.attempts.recordFailure(key);
    return refuse(MESSAGES.wrongCredentials);
  }
  context.attempts.reset(key);
  return {
    ok: true,
    photographerId: account.id,
    sessionVersion: account.sessionVersion,
  };
}

export async function resetPassword(
  context: AccountContext,
  input: { email: string; code: string; password: string },
): Promise<Outcome> {
  const key = attemptKey(context.ip, input.email);
  if (context.attempts.isBlocked(key)) return refuse(MESSAGES.tooManyAttempts);

  const passwordProblem = passwordError(input.password);
  if (passwordProblem)
    return { ok: false, fieldErrors: { password: passwordProblem } };

  const invite = await checkInvite(context, input.email, input.code);
  if (!invite.ok) return invite;

  const passwordHash = await hashPassword(input.password);
  const outcome = await inTransaction(context.db, async (tx) => {
    const updated = await tx
      .update(photographer)
      .set({
        passwordHash,
        sessionVersion: sql`${photographer.sessionVersion} + 1`,
      })
      .where(eq(photographer.email, normalizeEmail(input.email)))
      .returning({
        id: photographer.id,
        sessionVersion: photographer.sessionVersion,
      });
    const account = updated[0];
    if (!account) throw new Rollback(refuse(MESSAGES.noAccount));
    await consume(tx, invite.codeHash, account.id);
    return {
      ok: true as const,
      photographerId: account.id,
      sessionVersion: account.sessionVersion,
    };
  });
  if (outcome.ok) context.attempts.reset(key);
  return outcome;
}

/** Logged in: the other sessions fall on their next request, this one is reissued (AC 34). */
export async function changePassword(
  db: Db,
  photographerId: string,
  input: { currentPassword: string; newPassword: string },
): Promise<Outcome> {
  const newProblem = passwordError(input.newPassword);
  if (newProblem)
    return { ok: false, fieldErrors: { newPassword: newProblem } };

  const rows = await db
    .select({ passwordHash: photographer.passwordHash })
    .from(photographer)
    .where(eq(photographer.id, photographerId));
  const account = rows[0];
  if (
    !account ||
    !(await argon2.verify(account.passwordHash, input.currentPassword))
  ) {
    return refuse(MESSAGES.wrongCurrentPassword);
  }

  const passwordHash = await hashPassword(input.newPassword);
  const updated = await db
    .update(photographer)
    .set({
      passwordHash,
      sessionVersion: sql`${photographer.sessionVersion} + 1`,
    })
    .where(eq(photographer.id, photographerId))
    .returning({ sessionVersion: photographer.sessionVersion });
  const changed = updated[0];
  if (!changed) return refuse(MESSAGES.wrongCurrentPassword);
  return { ok: true, photographerId, sessionVersion: changed.sessionVersion };
}
