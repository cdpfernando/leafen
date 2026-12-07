import { createHash } from "node:crypto";

export const MIN_CODE_LENGTH = 12;

type Invite = { email: string; code: string };

/** The account key: lower case, no edge spaces (door 2). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * `INVITES` is `email:code` entries separated by commas (door 6). Spaces around an entry are
 * ignored, the e-mail is normalized, the code is kept exactly, and an entry whose code has fewer
 * than 12 characters is ignored.
 */
export function parseInvites(raw: string | undefined): Invite[] {
  if (!raw) return [];
  const invites: Invite[] = [];
  for (const entry of raw.split(",")) {
    const trimmed = entry.trim();
    const colon = trimmed.indexOf(":");
    if (colon <= 0) continue;
    const email = normalizeEmail(trimmed.slice(0, colon));
    const code = trimmed.slice(colon + 1);
    if (email && code.length >= MIN_CODE_LENGTH) invites.push({ email, code });
  }
  return invites;
}

/** With no usable entry, sign-up and reset do not exist (404). */
export function hasInvites(raw: string | undefined): boolean {
  return parseInvites(raw).length > 0;
}

export function isInvited(
  raw: string | undefined,
  email: string,
  code: string,
): boolean {
  const wanted = normalizeEmail(email);
  return parseInvites(raw).some(
    (invite) => invite.email === wanted && invite.code === code,
  );
}

/** What `consumed_invite.code_hash` stores: sha256 hex of `<normalized email>:<code>` (AD-036). */
export function inviteHash(email: string, code: string): string {
  return createHash("sha256")
    .update(`${normalizeEmail(email)}:${code}`)
    .digest("hex");
}
