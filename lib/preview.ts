import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import sharp, { type OutputInfo } from "sharp";
import type { Db } from "./db/client.ts";
import { photo, photographer, photographerLogo } from "./db/schema.ts";
import { findPhoto, type Reply } from "./photos.ts";
import { originalKey, previewKey, type Storage } from "./storage.ts";
import { PHOTO_MAX_BYTES, sniffPhotoType } from "./upload-rules.ts";

export const PREVIEW_MAX_SIDE = 1600;
/** The watermark's share of the preview's width, and its opacity (AC 42). */
export const WATERMARK_WIDTH = 0.35;
export const WATERMARK_OPACITY = 0.4;

// Inter (SIL OFL 1.1, lib/fonts/OFL.txt): the server does not promise any installed font.
const FONT_FILE = join(process.cwd(), "lib", "fonts", "Inter.ttf");

export type WatermarkBrand = {
  businessName: string;
  logo: Uint8Array | undefined;
};

/** The brand as it is now: the next preview takes it, the ones made stay (AC 43). */
export async function watermarkBrand(
  db: Db,
  photographerId: string,
): Promise<WatermarkBrand> {
  const [row] = await db
    .select({
      businessName: photographer.businessName,
      logo: photographerLogo.content,
    })
    .from(photographer)
    .leftJoin(
      photographerLogo,
      eq(photographerLogo.photographerId, photographer.id),
    )
    .where(eq(photographer.id, photographerId));
  return {
    businessName: row?.businessName ?? "",
    logo: row?.logo ?? undefined,
  };
}

/** Pango reads the text as markup: escaped, the name is drawn as she typed it. */
function asPlainText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** A white text, or the logo, as wide as 35% of the preview, at 40% opacity, as an RGBA PNG. */
async function watermark(
  brand: WatermarkBrand,
  width: number,
  height: number,
): Promise<Buffer> {
  const fit = {
    width: Math.max(1, Math.round(width * WATERMARK_WIDTH)),
    height: Math.max(1, Math.round(height * 0.8)),
    fit: "inside" as const,
  };
  let rgba: { data: Buffer; info: OutputInfo };
  if (brand.logo) {
    rgba = await sharp(brand.logo)
      .ensureAlpha()
      .resize(fit)
      .raw()
      .toBuffer({ resolveWithObject: true });
    for (let i = 3; i < rgba.data.length; i += 4)
      rgba.data[i] = Math.round(rgba.data[i] * WATERMARK_OPACITY);
  } else {
    const mask = await sharp({
      text: {
        text: asPlainText(brand.businessName),
        font: "Inter SemiBold",
        fontfile: FONT_FILE,
        dpi: 600,
      },
    })
      .resize(fit)
      .toColourspace("b-w")
      .extractChannel(0)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pixels = mask.info.width * mask.info.height;
    const data = Buffer.alloc(pixels * 4, 255);
    for (let i = 0; i < pixels; i++)
      data[i * 4 + 3] = Math.round(mask.data[i] * WATERMARK_OPACITY);
    rgba = { data, info: { ...mask.info, channels: 4 } };
  }
  return sharp(rgba.data, {
    raw: { width: rgba.info.width, height: rgba.info.height, channels: 4 },
  })
    .png()
    .toBuffer();
}

/**
 * The preview of an original (AC 39): EXIF orientation applied to the pixels, longest side up to
 * 1600 px with no enlargement, transparency on white, the watermark in the centre, and a JPEG with
 * no metadata. Throws when the original does not decode.
 */
export async function makePreview(
  original: Uint8Array,
  brand: WatermarkBrand,
): Promise<Buffer> {
  const base = await previewPixels(original);
  const { width, height } = base.info;
  return sharp(base.data, { raw: { width, height, channels: 3 } })
    .composite([
      { input: await watermark(brand, width, height), gravity: "centre" },
    ])
    .jpeg({ quality: 82 })
    .toBuffer();
}

/** The preview of `makePreview` with no watermark: same size, same JPEG, no metadata (door 5 of F4). */
export async function makeUnmarkedPreview(
  original: Uint8Array,
): Promise<Buffer> {
  const base = await previewPixels(original);
  const { width, height } = base.info;
  return sharp(base.data, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 82 })
    .toBuffer();
}

function previewPixels(original: Uint8Array) {
  return sharp(original)
    .autoOrient()
    .resize({
      width: PREVIEW_MAX_SIDE,
      height: PREVIEW_MAX_SIDE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .flatten({ background: "#ffffff" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
}

async function settle(
  db: Db,
  photoId: string,
  status: "ready" | "failed",
): Promise<void> {
  await db
    .update(photo)
    .set({ status })
    .where(and(eq(photo.id, photoId), eq(photo.status, "uploading")));
}

/**
 * `POST .../photos/<photoId>/preview` (AC 39 to AC 44): a photo already `ready` or `failed` is
 * answered as it is; otherwise the original is read through the storage, checked by its content,
 * and turned into `preview.jpg`.
 */
export async function requestPreview(
  db: Db,
  storage: Storage,
  photographerId: string,
  jobId: string,
  photoId: string,
): Promise<Reply> {
  const found = await findPhoto(db, photographerId, jobId, photoId);
  if (!found) return { status: 404, body: { error: "not_found" } };
  const preview = previewKey(photographerId, jobId, photoId);
  const ready = async (): Promise<Reply> => ({
    status: 200,
    body: { status: "ready", previewUrl: await storage.signRead(preview) },
  });
  const failed = async (): Promise<Reply> => {
    await settle(db, photoId, "failed");
    return { status: 200, body: { status: "failed" } };
  };
  if (found.photo.status === "ready") return ready();
  if (found.photo.status === "failed")
    return { status: 200, body: { status: "failed" } };

  const original = originalKey(photographerId, jobId, photoId);
  const size = await storage.size(original);
  if (size === undefined)
    return { status: 409, body: { error: "original_missing" } };
  if (size > PHOTO_MAX_BYTES) return failed();
  const bytes = await storage.read(original);
  if (!bytes) return { status: 409, body: { error: "original_missing" } };
  if (!sniffPhotoType(bytes)) return failed();

  let jpeg: Buffer;
  try {
    jpeg = await makePreview(bytes, await watermarkBrand(db, photographerId));
  } catch {
    return failed();
  }
  await storage.write(preview, jpeg, "image/jpeg");
  await settle(db, photoId, "ready");
  return ready();
}
