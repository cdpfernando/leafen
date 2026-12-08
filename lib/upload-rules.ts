/**
 * The photo rules the browser and the server share. Nothing here imports the database, the
 * storage or React: the job page bundles it as it is.
 */

/** 50 MB, read as 50 MiB (plan, Assumptions). */
export const PHOTO_MAX_BYTES = 52_428_800;
/** No job holds more (AC 29). */
export const PHOTOS_PER_JOB = 1000;
export const FILE_NAME_MAX = 255;

export type PhotoType = "image/jpeg" | "image/png";

const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** JPEG or PNG by the first bytes, never by the name or the type the system reports. */
export function sniffPhotoType(bytes: Uint8Array): PhotoType | undefined {
  if (JPEG.every((byte, index) => bytes[index] === byte)) return "image/jpeg";
  if (PNG.every((byte, index) => bytes[index] === byte)) return "image/png";
  return undefined;
}

/** The bytes `sniffPhotoType` needs. */
export const SNIFF_BYTES = PNG.length;

/** What a folder of Windows or macOS brings along; skipped without a word (plan, Assumptions). */
export function isSystemFile(name: string): boolean {
  return (
    name.startsWith(".") ||
    name.toLowerCase() === "thumbs.db" ||
    name.toLowerCase() === "desktop.ini"
  );
}

export type BrowserVerdict =
  | { ok: true; contentType: PhotoType }
  | { ok: false; reason: "type" | "size" };

/** The browser's courtesy check (AC 24, AC 25); the server checks the content again. */
export function checkInBrowser(
  firstBytes: Uint8Array,
  size: number,
): BrowserVerdict {
  const contentType = sniffPhotoType(firstBytes);
  if (!contentType) return { ok: false, reason: "type" };
  if (size < 1 || size > PHOTO_MAX_BYTES) return { ok: false, reason: "size" };
  return { ok: true, contentType };
}

export function fileNameIsValid(name: string): boolean {
  return (
    name.length > 0 &&
    [...name].length <= FILE_NAME_MAX &&
    !name.includes("/") &&
    !name.includes("\\")
  );
}

const collator = new Intl.Collator("pt-BR", {
  numeric: true,
  sensitivity: "base",
});

/** Natural order of file names, case ignored; names equal but for case keep a fixed order. */
export function compareFileNames(a: string, b: string): number {
  return collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}

/** The minimum of a dropped folder's entry the page reads (`FileSystemEntry`). */
export type DroppedEntry =
  | {
      isFile: true;
      isDirectory: false;
      file(done: (file: File) => void, fail?: (error: unknown) => void): void;
    }
  | {
      isFile: false;
      isDirectory: true;
      createReader(): {
        readEntries(
          done: (entries: DroppedEntry[]) => void,
          fail?: (error: unknown) => void,
        ): void;
      };
    };

/** Every file under the dropped entries, subfolders included (AC 23). */
export async function filesOfEntries(entries: DroppedEntry[]): Promise<File[]> {
  const files: File[] = [];
  for (const entry of entries) {
    if (entry.isFile) {
      files.push(
        await new Promise<File>((resolve, reject) =>
          entry.file(resolve, reject),
        ),
      );
    } else {
      const reader = entry.createReader();
      // readEntries answers in pages until it answers an empty one.
      for (;;) {
        const page = await new Promise<DroppedEntry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject),
        );
        if (page.length === 0) break;
        files.push(...(await filesOfEntries(page)));
      }
    }
  }
  return files;
}

// Texto de tela da F3.
export const UPLOAD_MESSAGES = {
  type: "Exporte em JPEG",
  size: "Maior que 50 MB",
  nameTaken: "Outra foto com este nome já está no trabalho",
  tooMany: "Limite de 1000 fotos por trabalho",
  network: "Falha de rede",
  invalidName: "Nome de arquivo inválido",
} as const;

const MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

const saoPaulo = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

/** `DD mmm AAAA` in Brasília time (AC 10). */
export function formatJobDate(date: Date): string {
  const parts = Object.fromEntries(
    saoPaulo.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return `${parts.day.padStart(2, "0")} ${MONTHS[Number(parts.month) - 1]} ${parts.year}`;
}

export function photoCount(n: number): string {
  return n === 1 ? "1 foto" : `${n} fotos`;
}

export function packageLine(packageSize: number): string {
  return `Pacote: ${photoCount(packageSize)}`;
}

export function sentCount(n: number): string {
  return n === 1 ? "1 enviada" : `${n} enviadas`;
}

/** The line of the job-delete box (AC 17). */
export function deleteJobWarning(n: number): string {
  if (n === 0) return "Isso não pode ser desfeito.";
  if (n === 1) return "A foto será apagada. Isso não pode ser desfeito.";
  return `As ${n} fotos serão apagadas. Isso não pode ser desfeito.`;
}

export const DELETE_FAILED = "Não foi possível apagar agora. Tente de novo.";
