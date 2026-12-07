"use server";

import { redirect } from "next/navigation";
import {
  changePassword,
  type FieldErrors,
  logIn,
  type Outcome,
  resetPassword,
  signUp,
} from "@/lib/account.ts";
import { sharedAttempts } from "@/lib/attempts.ts";
import { saveBrand } from "@/lib/brand.ts";
import { getDb } from "@/lib/db/client.ts";
import { hasInvites } from "@/lib/invites.ts";
import { MESSAGES } from "@/lib/messages.ts";
import { clientIp, currentSession, setFlash, startSession } from "./request.ts";

export type FormState = {
  formError?: string;
  fieldErrors?: FieldErrors & { logo?: string };
  /** What she typed, given back after a refusal; never a password or the file. */
  values?: Record<string, string>;
};

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function refused(outcome: Outcome, values: Record<string, string>): FormState {
  if (outcome.ok) return {};
  return {
    formError: outcome.formError,
    fieldErrors: outcome.fieldErrors,
    values,
  };
}

async function accountContext() {
  return {
    db: getDb(),
    attempts: sharedAttempts(),
    invites: process.env.INVITES,
    ip: await clientIp(),
  };
}

export async function logInAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = text(formData, "email");
  const outcome = await logIn(await accountContext(), {
    email,
    password: text(formData, "password"),
  });
  if (!outcome.ok) return refused(outcome, { email });
  await startSession(outcome);
  redirect("/dashboard");
}

export async function signUpAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    businessName: text(formData, "businessName"),
    email: text(formData, "email"),
    code: text(formData, "code"),
  };
  // The proxy answers 404 first; this only guards a request that slipped past it.
  if (!hasInvites(process.env.INVITES))
    return { formError: MESSAGES.invalidInvite, values };
  const outcome = await signUp(await accountContext(), {
    ...values,
    password: text(formData, "password"),
  });
  if (!outcome.ok) return refused(outcome, values);
  await startSession(outcome);
  redirect("/dashboard");
}

export async function resetPasswordAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    email: text(formData, "email"),
    code: text(formData, "code"),
  };
  if (!hasInvites(process.env.INVITES))
    return { formError: MESSAGES.invalidInvite, values };
  const outcome = await resetPassword(await accountContext(), {
    ...values,
    password: text(formData, "password"),
  });
  if (!outcome.ok) return refused(outcome, values);
  await startSession(outcome);
  redirect("/dashboard");
}

export async function changePasswordAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await currentSession();
  if (!session) redirect("/login");
  const outcome = await changePassword(getDb(), session.photographerId, {
    currentPassword: text(formData, "currentPassword"),
    newPassword: text(formData, "newPassword"),
  });
  if (!outcome.ok) return refused(outcome, {});
  await startSession(outcome);
  await setFlash("password");
  redirect("/dashboard/password");
}

export async function saveBrandAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await currentSession();
  if (!session) redirect("/login");
  const businessName = text(formData, "businessName");
  const file = formData.get("logo");
  const logo =
    file instanceof File && file.size > 0
      ? new Uint8Array(await file.arrayBuffer())
      : undefined;
  const result = await saveBrand(getDb(), session.photographerId, {
    businessName,
    logo,
  });
  if (!result.ok)
    return { fieldErrors: result.fieldErrors, values: { businessName } };
  await setFlash("brand");
  redirect("/dashboard/brand");
}
