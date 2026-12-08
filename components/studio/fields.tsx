"use client";

import { useState } from "react";
import { VisibilityIcon, VisibilityOffIcon } from "./icons.tsx";
import { FieldError } from "./messages.tsx";

const inputBase =
  "w-full rounded border px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/70 transition-colors duration-[120ms] ease-state-change focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary";

/** `low` on the Login screens, `surface` inside the dashboard cards. */
export type FieldTone = "low" | "surface";

function inputClass(tone: FieldTone, error: string | undefined): string {
  const background =
    tone === "low" ? "bg-light-surface-container-low" : "bg-light-surface";
  const border = error ? "border-error" : "border-light-outline-variant";
  return `${inputBase} ${background} ${border}`;
}

export function TextField({
  label,
  name,
  type = "text",
  autoComplete,
  placeholder,
  defaultValue,
  error,
  tone = "low",
  inputMode,
}: {
  label: string;
  name: string;
  type?: "text" | "email";
  autoComplete: string;
  placeholder: string;
  defaultValue?: string;
  error?: string;
  tone?: FieldTone;
  inputMode?: "email" | "numeric";
}) {
  const errorId = `${name}-error`;
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-label text-label-md text-light-on-surface">
        {label}
      </span>
      <input
        type={type}
        name={name}
        autoComplete={autoComplete}
        placeholder={placeholder}
        defaultValue={defaultValue}
        inputMode={inputMode}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={inputClass(tone, error)}
      />
      {error ? <FieldError id={errorId} message={error} /> : null}
    </label>
  );
}

export function PasswordField({
  label,
  name,
  autoComplete,
  placeholder,
  hint,
  error,
  tone = "low",
  aside,
}: {
  label: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  placeholder: string;
  hint?: string;
  error?: string;
  tone?: FieldTone;
  /** A link at the right of the label, like "Esqueci minha senha". */
  aside?: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  const id = `field-${name}`;
  const describedBy = error
    ? `${name}-error`
    : hint
      ? `${name}-hint`
      : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label
          htmlFor={id}
          className="font-label text-label-md text-light-on-surface"
        >
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${inputClass(tone, error)} pr-10`}
        />
        <button
          type="button"
          onClick={() => setVisible((shown) => !shown)}
          aria-label={
            visible
              ? `Ocultar ${label.toLowerCase()}`
              : `Mostrar ${label.toLowerCase()}`
          }
          aria-pressed={visible}
          className="absolute top-1/2 right-2.5 -translate-y-1/2 text-light-on-surface-variant transition-colors duration-[120ms] hover:text-light-on-surface"
        >
          {visible ? (
            <VisibilityOffIcon className="size-[18px]" />
          ) : (
            <VisibilityIcon className="size-[18px]" />
          )}
        </button>
      </div>
      {error ? (
        <FieldError id={`${name}-error`} message={error} />
      ) : hint ? (
        <span
          id={`${name}-hint`}
          className="font-body text-body-sm text-light-on-surface-variant"
        >
          {hint}
        </span>
      ) : null}
    </div>
  );
}
