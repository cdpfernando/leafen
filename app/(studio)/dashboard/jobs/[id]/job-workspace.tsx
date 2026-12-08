"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type DragEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AddPhotoIcon,
  CloudUploadIcon,
  DeleteIcon,
  EditIcon,
  ErrorIcon,
  ExpandMoreIcon,
  FolderOpenIcon,
  InfoIcon,
  WarningIcon,
} from "@/components/studio/icons.tsx";
import { BackToJobs, DraftBadge } from "@/components/studio/job-parts.tsx";
import type { PhotoStatus } from "@/lib/db/schema.ts";
import {
  checkInBrowser,
  compareFileNames,
  type DroppedEntry,
  filesOfEntries,
  isSystemFile,
  type PhotoType,
  packageLine,
  SNIFF_BYTES,
  sentCount,
  UPLOAD_MESSAGES,
} from "@/lib/upload-rules.ts";
import type { DeleteState } from "../../../job-actions.ts";
import { ConfirmBox } from "../confirm-box.tsx";

export type GridPhoto = {
  id: string;
  fileName: string;
  byteSize: number;
  status: PhotoStatus;
  previewUrl: string | undefined;
};

/** A card of the grid; `stalled` is a photo in `uploading` that this page is not sending (AC 31). */
type Card = {
  name: string;
  photoId?: string;
  state: "sending" | "ready" | "failed" | "stalled";
  previewUrl?: string;
};

type NotSent = { key: number; name: string; message: string };
type Batch = {
  total: number;
  done: number;
  skipped: number;
  running: boolean;
};
type Item = { file: File; contentType: PhotoType };

/** At most 3 files between register, send and preview at once (plan, Assumptions). */
const IN_FLIGHT = 3;

const REFUSALS: Record<string, string> = {
  unsupported_type: UPLOAD_MESSAGES.type,
  too_large: UPLOAD_MESSAGES.size,
  invalid_name: UPLOAD_MESSAGES.invalidName,
  name_taken: UPLOAD_MESSAGES.nameTaken,
  too_many_photos: UPLOAD_MESSAGES.tooMany,
};

function toLogin(response: Response): boolean {
  // A session that ran out mid-batch: the proxy's 303 lands the fetch on the login page.
  if (response.redirected && new URL(response.url).pathname === "/login") {
    window.location.assign("/login");
    return true;
  }
  return false;
}

function folderInput() {
  // `webkitdirectory` is not in React's attribute types; every browser that uploads reads it.
  return { webkitdirectory: "", directory: "" } as object;
}

export function JobWorkspace({
  jobId,
  clientName,
  packageSize,
  photos,
  deletePhoto,
}: {
  jobId: string;
  clientName: string;
  packageSize: number;
  photos: GridPhoto[];
  deletePhoto: (state: DeleteState, formData: FormData) => Promise<DeleteState>;
}) {
  const router = useRouter();
  const [overlay, setOverlay] = useState<Record<string, Card>>({});
  const [batch, setBatch] = useState<Batch>();
  const [notSent, setNotSent] = useState<NotSent[]>([]);
  const queue = useRef<Item[]>([]);
  const inFlight = useRef(0);

  const serverCards = useMemo(
    () =>
      new Map(
        photos.map((photo): [string, Card] => [
          photo.fileName,
          {
            name: photo.fileName,
            photoId: photo.id,
            state: photo.status === "uploading" ? "stalled" : photo.status,
            previewUrl: photo.previewUrl,
          },
        ]),
      ),
    [photos],
  );

  // Fresh server data wins over what a finished send left on the page; sends in flight stay.
  // biome-ignore lint/correctness/useExhaustiveDependencies: serverCards is the trigger, a new server render clears finished sends
  useEffect(() => {
    setOverlay((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([, card]) => card.state === "sending"),
      ),
    );
  }, [serverCards]);

  const cards = useMemo(() => {
    const merged = new Map(serverCards);
    for (const card of Object.values(overlay)) merged.set(card.name, card);
    return [...merged.values()].sort((a, b) =>
      compareFileNames(a.name, b.name),
    );
  }, [serverCards, overlay]);

  const running = batch?.running ?? false;
  const sent = cards.filter((card) => card.photoId).length;

  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const putCard = useCallback((card: Card) => {
    setOverlay((current) => ({ ...current, [card.name]: card }));
  }, []);
  const dropCard = useCallback((name: string) => {
    setOverlay((current) => {
      const { [name]: _gone, ...rest } = current;
      return rest;
    });
  }, []);
  const count = useCallback((change: Partial<Batch>) => {
    setBatch((current) =>
      current
        ? {
            ...current,
            total: current.total + (change.total ?? 0),
            done: current.done + (change.done ?? 0),
            skipped: current.skipped + (change.skipped ?? 0),
          }
        : current,
    );
  }, []);
  const refusals = useRef(0);
  const refuse = useCallback((name: string, message: string) => {
    refusals.current += 1;
    const key = refusals.current;
    setNotSent((current) => [...current, { key, name, message }]);
  }, []);

  const send = useCallback(
    async ({ file, contentType }: Item) => {
      const name = file.name;
      const stalled = (photoId: string) => {
        putCard({ name, photoId, state: "stalled" });
        refuse(name, UPLOAD_MESSAGES.network);
        count({ done: 1 });
      };
      let registered: Response;
      try {
        registered = await fetch(`/dashboard/jobs/${jobId}/photos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: name,
            byteSize: file.size,
            contentType,
          }),
        });
      } catch {
        dropCard(name);
        refuse(name, UPLOAD_MESSAGES.network);
        count({ done: 1 });
        return;
      }
      if (toLogin(registered)) return;
      if (registered.status !== 201) {
        dropCard(name);
        if (registered.status === 200) {
          count({ total: -1, skipped: 1 });
          return;
        }
        const { error } = (await registered.json().catch(() => ({}))) as {
          error?: string;
        };
        const message = (error && REFUSALS[error]) || UPLOAD_MESSAGES.network;
        refuse(name, message);
        if (registered.status >= 500) count({ done: 1 });
        else count({ total: -1 });
        return;
      }
      const { photoId, uploadUrl } = (await registered.json()) as {
        photoId: string;
        uploadUrl: string;
      };
      putCard({ name, photoId, state: "sending" });
      try {
        const put = await fetch(uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": contentType },
          body: file,
        });
        if (!put.ok) return stalled(photoId);
      } catch {
        return stalled(photoId);
      }
      let made: Response;
      try {
        made = await fetch(
          `/dashboard/jobs/${jobId}/photos/${photoId}/preview`,
          { method: "POST" },
        );
      } catch {
        return stalled(photoId);
      }
      if (toLogin(made)) return;
      if (made.status !== 200) return stalled(photoId);
      const result = (await made.json()) as {
        status: "ready" | "failed";
        previewUrl?: string;
      };
      putCard({
        name,
        photoId,
        state: result.status,
        previewUrl: result.previewUrl,
      });
      count({ done: 1 });
    },
    [jobId, putCard, dropCard, refuse, count],
  );

  const pump = useCallback(() => {
    while (inFlight.current < IN_FLIGHT && queue.current.length > 0) {
      const item = queue.current.shift() as Item;
      inFlight.current += 1;
      send(item).finally(() => {
        inFlight.current -= 1;
        if (queue.current.length > 0) pump();
        else if (inFlight.current === 0) {
          setBatch((current) =>
            current ? { ...current, running: false } : current,
          );
          router.refresh();
        }
      });
    }
  }, [send, router]);

  /** A selection, a folder or a drop: checked here first, then sent (AC 24, AC 25, AC 27). */
  const take = useCallback(
    async (files: File[]) => {
      const accepted: Item[] = [];
      const seen = new Map<string, number>();
      let skipped = 0;
      for (const file of files) {
        if (isSystemFile(file.name)) continue;
        const head = new Uint8Array(
          await file.slice(0, SNIFF_BYTES).arrayBuffer(),
        );
        const verdict = checkInBrowser(head, file.size);
        if (!verdict.ok) {
          refuse(
            file.name,
            verdict.reason === "type"
              ? UPLOAD_MESSAGES.type
              : UPLOAD_MESSAGES.size,
          );
          continue;
        }
        // A folder with subfolders can bring a name twice: AD-040 against the first one.
        const earlier = seen.get(file.name);
        if (earlier !== undefined) {
          if (earlier === file.size) skipped += 1;
          else refuse(file.name, UPLOAD_MESSAGES.nameTaken);
          continue;
        }
        seen.set(file.name, file.size);
        accepted.push({ file, contentType: verdict.contentType });
      }
      if (accepted.length === 0 && skipped === 0) return;
      const fresh = inFlight.current === 0 && queue.current.length === 0;
      setBatch((current) =>
        fresh || !current
          ? {
              total: accepted.length,
              done: 0,
              skipped,
              running: accepted.length > 0,
            }
          : {
              ...current,
              total: current.total + accepted.length,
              skipped: current.skipped + skipped,
              running: true,
            },
      );
      for (const item of accepted) {
        const known = serverCards.get(item.file.name);
        if (!known || known.state === "stalled")
          putCard({
            name: item.file.name,
            photoId: known?.photoId,
            state: "sending",
          });
      }
      queue.current.push(...accepted);
      pump();
    },
    [pump, putCard, refuse, serverCards],
  );

  const onDrop = useCallback(
    async (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      const entries = [...event.dataTransfer.items]
        .map((item) => item.webkitGetAsEntry?.())
        .filter(Boolean) as unknown as DroppedEntry[];
      const files =
        entries.length > 0
          ? await filesOfEntries(entries)
          : [...event.dataTransfer.files];
      await take(files);
    },
    [take],
  );

  const pickers = () => (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded bg-light-primary px-5 py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-[120ms] ease-state-change focus-within:ring-2 focus-within:ring-light-primary focus-within:ring-offset-2 focus-within:ring-offset-light-surface-container-low hover:bg-terracota">
        <input
          type="file"
          accept="image/jpeg,image/png"
          multiple
          className="sr-only"
          onChange={(event) => {
            const files = [...(event.currentTarget.files ?? [])];
            event.currentTarget.value = "";
            void take(files);
          }}
        />
        <AddPhotoIcon className="size-[18px]" />
        <span>Selecionar fotos</span>
      </label>
      <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded border border-light-outline-variant bg-light-surface px-5 py-2.5 font-label text-label-lg text-light-on-surface transition-colors duration-[120ms] ease-state-change focus-within:ring-2 focus-within:ring-light-primary hover:bg-light-surface-container">
        <input
          type="file"
          multiple
          className="sr-only"
          {...folderInput()}
          onChange={(event) => {
            const files = [...(event.currentTarget.files ?? [])];
            event.currentTarget.value = "";
            void take(files);
          }}
        />
        <FolderOpenIcon className="size-[18px]" />
        <span>Selecionar pasta</span>
      </label>
    </div>
  );

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 py-10 lg:px-8">
      <BackToJobs />
      <section className="flex flex-col justify-between gap-4 border-light-outline-variant border-b pb-6 sm:flex-row sm:items-end">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <DraftBadge />
            <span
              data-testid="package-line"
              className="font-label text-label-md text-light-on-surface-variant tabular-nums"
            >
              {running || sent === 0
                ? packageLine(packageSize)
                : `${packageLine(packageSize)} · ${sentCount(sent)}`}
            </span>
          </div>
          <h1 className="text-balance break-words font-headline text-headline-lg-mobile text-light-on-surface md:text-headline-lg">
            {clientName}
          </h1>
        </div>
        <Link
          href={`/dashboard/jobs/${jobId}/edit`}
          className="inline-flex items-center gap-1.5 self-start font-label text-label-lg text-light-primary hover:underline sm:self-auto"
        >
          <EditIcon className="size-[18px]" />
          <span>Editar</span>
        </Link>
      </section>

      {batch ? (
        <section
          aria-label="Progresso do envio"
          className="flex flex-col gap-4"
        >
          {running ? (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded border border-warning/20 bg-warning-container px-4 py-3 text-on-warning-container"
            >
              <InfoIcon className="size-[18px] shrink-0" />
              <span className="font-label text-label-md">
                Mantenha esta página aberta até terminar
              </span>
            </div>
          ) : null}
          <div className="flex flex-col gap-3 rounded-md border border-light-outline-variant bg-light-surface-container-low p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                data-testid="progress"
                className="font-body text-light-on-surface text-title-md tabular-nums"
              >
                {`${batch.done} de ${batch.total}`}
              </span>
              {batch.skipped > 0 ? (
                <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  {`${batch.skipped} já estavam no trabalho`}
                </span>
              ) : null}
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-light-surface-container">
              <div
                className="h-full rounded-full bg-light-primary transition-[width] duration-[240ms]"
                style={{
                  width: `${batch.total > 0 ? (batch.done / batch.total) * 100 : 100}%`,
                }}
              />
            </div>
          </div>
        </section>
      ) : null}

      {cards.length === 0 ? (
        <>
          <section
            aria-label="Envio de fotografias"
            onDragOver={(event) => event.preventDefault()}
            onDrop={onDrop}
            className="flex flex-col items-center gap-5 rounded-md border border-light-primary border-dashed bg-light-surface-container-low p-8 text-center sm:p-12"
          >
            <div className="flex size-14 items-center justify-center rounded-full bg-light-primary-container text-light-on-primary-container">
              <CloudUploadIcon className="size-[26px]" />
            </div>
            <h2 className="text-balance font-title text-light-on-surface text-title-lg">
              Arraste as fotos ou selecione a pasta
            </h2>
            {pickers()}
            <span className="font-body text-body-sm text-light-on-surface-variant">
              JPEG ou PNG, até 50 MB cada
            </span>
          </section>
          <section className="flex items-center justify-center py-6">
            <p className="font-body text-body-md text-light-on-surface-variant">
              Nenhuma foto ainda.
            </p>
          </section>
        </>
      ) : (
        <>
          <section
            aria-label="Envio de fotografias"
            onDragOver={(event) => event.preventDefault()}
            onDrop={onDrop}
            className="flex flex-col items-center justify-between gap-3 rounded-md border border-light-primary border-dashed bg-light-surface-container-low px-5 py-3 sm:flex-row"
          >
            <span className="font-body text-body-md text-light-on-surface-variant">
              Arraste mais fotos ou selecione — JPEG ou PNG, até 50 MB cada
            </span>
            {pickers()}
          </section>
          <section
            aria-label="Fotografias do trabalho"
            data-dims
            className="grid grid-cols-2 items-stretch gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
          >
            {cards.map((card) => (
              <PhotoCard
                key={card.name}
                card={card}
                deletePhoto={deletePhoto}
              />
            ))}
          </section>
        </>
      )}

      {notSent.length > 0 ? (
        <details
          open
          className="group overflow-hidden rounded-md border border-light-outline-variant bg-light-surface-container-low"
        >
          <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-4 px-5 py-3.5 transition-colors duration-[120ms] hover:bg-light-surface-container/50 [&::-webkit-details-marker]:hidden">
            <div className="flex items-center gap-2 text-on-error-container">
              <ErrorIcon className="size-[18px] text-error" />
              <span className="font-body text-light-on-surface text-title-md tabular-nums">
                {`Não enviados (${notSent.length})`}
              </span>
            </div>
            <ExpandMoreIcon className="size-5 text-light-on-surface-variant" />
          </summary>
          <ul className="flex flex-col gap-2 border-light-outline-variant/60 border-t px-5 pt-2 pb-4">
            {notSent.map((entry) => (
              <li
                key={entry.key}
                className="break-words font-body text-body-md text-light-on-surface-variant tabular-nums"
              >
                {`${entry.name} — ${entry.message}`}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </main>
  );
}

function PhotoCard({
  card,
  deletePhoto,
}: {
  card: Card;
  deletePhoto: (state: DeleteState, formData: FormData) => Promise<DeleteState>;
}) {
  const dialog = card.photoId ? `delete-photo-${card.photoId}` : undefined;
  const footer = (border: string) => (
    <div
      className={`flex items-center justify-between gap-2 bg-light-surface-container-low px-3 py-2 ${border}`}
    >
      <span className="min-w-0 truncate font-label text-label-sm text-light-on-surface-variant tabular-nums">
        {card.name}
      </span>
      {dialog && card.state !== "sending" ? (
        <button
          type="button"
          popoverTarget={dialog}
          className="shrink-0 font-label text-error text-label-sm hover:underline"
        >
          Apagar
        </button>
      ) : null}
    </div>
  );

  let body: React.ReactNode;
  let frame = "border-light-outline-variant bg-light-surface-container-low";
  let line = "";
  if (card.state === "ready" && card.previewUrl) {
    body = (
      <div className="aspect-square w-full overflow-hidden bg-light-surface-container">
        <Image
          unoptimized
          src={card.previewUrl}
          alt={card.name}
          width={400}
          height={400}
          className="size-full object-cover"
        />
      </div>
    );
  } else if (card.state === "failed") {
    frame = "border-warning/40 bg-warning-container/40";
    line = "border-t border-warning/20";
    body = (
      <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 p-3 text-center text-on-warning-container">
        <WarningIcon className="size-6" />
        <span className="font-label text-label-sm">Prévia falhou</span>
      </div>
    );
  } else if (card.state === "stalled") {
    frame = "border-error/40 bg-error-container/50";
    line = "border-t border-error/20";
    body = (
      <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 p-3 text-center text-on-error-container">
        <ErrorIcon className="size-6" />
        <span className="font-label text-label-sm">
          Envio não terminou — selecione a pasta de novo
        </span>
      </div>
    );
  } else {
    body = (
      <div className="flex aspect-square w-full flex-col items-center justify-center gap-2.5 bg-light-surface-container/50 p-3 text-center">
        <span
          aria-hidden="true"
          className="size-6 animate-spin rounded-full border-2 border-light-outline-variant border-t-light-primary"
        />
        <span className="font-label text-label-sm text-light-on-surface-variant">
          Enviando
        </span>
      </div>
    );
  }

  return (
    <article
      data-testid="photo-card"
      data-name={card.name}
      className={`flex flex-col overflow-hidden rounded-md border ${frame}`}
    >
      {body}
      {footer(line)}
      {dialog && card.photoId ? (
        <ConfirmBox
          id={dialog}
          icon={<DeleteIcon className="size-5" />}
          title="Apagar esta foto?"
          text="A foto e a prévia serão apagadas."
          confirmLabel="Apagar foto"
          action={deletePhoto}
          fields={{ photoId: card.photoId }}
        />
      ) : null}
    </article>
  );
}
