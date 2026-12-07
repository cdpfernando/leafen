import { normalizeEmail } from "./invites.ts";

export const MAX_FAILURES = 5;
export const WINDOW_MS = 15 * 60 * 1000;

/**
 * Failed attempts per IP and e-mail pair, in memory: one replica, and the count is lost when the
 * service sleeps (plan, Out of scope). Five failures inside 15 minutes block the pair.
 */
export class Attempts {
  private readonly failures = new Map<string, number[]>();

  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  private recent(key: string): number[] {
    const since = this.now() - WINDOW_MS;
    const kept = (this.failures.get(key) ?? []).filter((at) => at > since);
    if (kept.length > 0) this.failures.set(key, kept);
    else this.failures.delete(key);
    return kept;
  }

  isBlocked(key: string): boolean {
    return this.recent(key).length >= MAX_FAILURES;
  }

  recordFailure(key: string): void {
    this.failures.set(key, [...this.recent(key), this.now()]);
  }

  reset(key: string): void {
    this.failures.delete(key);
  }
}

export function attemptKey(ip: string, email: string): string {
  return `${ip}|${normalizeEmail(email)}`;
}

const shared = globalThis as typeof globalThis & {
  __leafenAttempts?: Attempts;
};

export function sharedAttempts(): Attempts {
  shared.__leafenAttempts ??= new Attempts();
  return shared.__leafenAttempts;
}
