import { MESSAGES } from "./messages.ts";

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;
export const BUSINESS_NAME_MAX = 80;

function length(text: string): number {
  return [...text].length;
}

export function passwordError(password: string): string | undefined {
  if (length(password) < PASSWORD_MIN) return MESSAGES.passwordShort;
  if (length(password) > PASSWORD_MAX) return MESSAGES.passwordLong;
  return undefined;
}

export function businessNameError(name: string): string | undefined {
  const size = length(name.trim());
  return size < 1 || size > BUSINESS_NAME_MAX
    ? MESSAGES.businessName
    : undefined;
}
