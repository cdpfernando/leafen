import { CheckCircleIcon, ErrorIcon } from "./icons.tsx";

/** A refusal of the whole form, above the fields (the banner of `reset-password-desktop`). */
export function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-center gap-2.5 rounded border border-error/20 bg-error-container px-4 py-3 text-on-error-container"
    >
      <ErrorIcon className="size-[18px] shrink-0" />
      <span className="font-body text-body-md">{message}</span>
    </div>
  );
}

/** A success, in a banner of the same shape in the theme's success colour. */
export function SuccessBanner({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2.5 rounded border border-success/20 bg-success-container px-4 py-3 text-on-success-container"
    >
      <CheckCircleIcon className="size-[18px] shrink-0" />
      <span className="font-body text-body-md">{message}</span>
    </div>
  );
}

/** A refusal of one field, under it (the error of `brand-error-desktop`). */
export function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p
      id={id}
      role="alert"
      className="flex items-center gap-1.5 pt-1 text-error"
    >
      <ErrorIcon className="size-4 shrink-0" />
      <span className="font-body text-body-sm">{message}</span>
    </p>
  );
}
