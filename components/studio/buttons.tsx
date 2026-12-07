import { ArrowForwardIcon } from "./icons.tsx";

/** The primary button of the Login screens: full width, with the arrow. */
export function SubmitWide({
  label,
  pending,
}: {
  label: string;
  pending: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded bg-light-primary px-5 py-3 font-label text-label-lg text-light-on-primary transition-colors duration-[120ms] ease-state-change hover:bg-terracota focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface disabled:opacity-80"
    >
      <span>{label}</span>
      <ArrowForwardIcon className="size-[18px]" />
    </button>
  );
}

/** The primary button of the dashboard cards: as wide as its label. */
export function SubmitCompact({
  label,
  pending,
}: {
  label: string;
  pending: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex items-center justify-center gap-2 self-start rounded bg-light-primary px-6 py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-[120ms] ease-state-change hover:bg-terracota focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface-container-low disabled:opacity-80"
    >
      {label}
    </button>
  );
}
