import "server-only";
import { createHash } from "node:crypto";
import sharp, { type Metadata, type OutputInfo } from "sharp";
import {
  MEDIA_KIND_SPECS,
  MEDIA_MAX_INPUT_EDGE,
  MEDIA_MAX_INPUT_PIXELS,
  MEDIA_MAX_UPLOAD_BYTES,
  MEDIA_THUMB_EDGE,
  formatBytes,
  type MediaInputType,
  type MediaKind,
} from "./limits";
import type { MediaFileInfo } from "./model";

/**
 * Image checks and re-encoding (Phase 8D, D-080; PHASE_8_PLAN §6).
 * - The type comes from the file's first bytes, never from its name or the
 *   browser's declared type; the decoder must agree.
 * - Only JPEG, PNG and still WebP; no SVG (scripts), GIF or animated images.
 * - Size and dimension limits before decoding (decompression-bomb guard).
 * - The output is always a new WebP: rotated upright, colour converted to
 *   sRGB, every piece of metadata (EXIF, GPS, camera data) removed.
 */

export type ProcessedImage = {
  original: { type: MediaInputType; bytes: number; width: number; height: number };
  full: { data: Buffer; info: MediaFileInfo };
  thumb: { data: Buffer; info: MediaFileInfo };
  contentHash: string;
};

export type ProcessResult = { ok: true; image: ProcessedImage } | { ok: false; message: string };

export function sniffImageType(data: Uint8Array): MediaInputType | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (data.length >= 8 && png.every((b, i) => data[i] === b)) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...data.subarray(from, to));
  if (data.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

const SHARP_FORMAT: Record<MediaInputType, string> = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" };

export async function processImage(data: Buffer, kind: MediaKind): Promise<ProcessResult> {
  const spec = MEDIA_KIND_SPECS[kind];
  if (data.length === 0) return { ok: false, message: "The file is empty." };
  if (data.length > MEDIA_MAX_UPLOAD_BYTES) return { ok: false, message: `The file is ${formatBytes(data.length)}. The largest upload is ${formatBytes(MEDIA_MAX_UPLOAD_BYTES)}.` };
  const type = sniffImageType(data);
  if (!type) return { ok: false, message: "Upload a JPEG, PNG or WebP image. Other formats, including SVG and GIF, are not accepted." };

  const input = { limitInputPixels: MEDIA_MAX_INPUT_PIXELS, failOn: "error" as const, animated: false };
  let meta: Metadata;
  try {
    meta = await sharp(data, input).metadata();
  } catch {
    return { ok: false, message: "The image could not be read. It may be damaged or too large." };
  }
  if (meta.format !== SHARP_FORMAT[type]) return { ok: false, message: "The file's contents do not match an accepted image format." };
  if ((meta.pages ?? 1) > 1) return { ok: false, message: "Animated images are not accepted. Upload a still image." };
  if (!meta.width || !meta.height) return { ok: false, message: "The image could not be read." };
  // Orientations 5–8 are rotated by 90°, so width and height swap once upright.
  const turned = (meta.orientation ?? 1) >= 5;
  const width = turned ? meta.height : meta.width;
  const height = turned ? meta.width : meta.height;
  if (width > MEDIA_MAX_INPUT_EDGE || height > MEDIA_MAX_INPUT_EDGE) {
    return { ok: false, message: `The image is ${width} × ${height} pixels. The largest accepted is ${MEDIA_MAX_INPUT_EDGE} pixels on each side.` };
  }
  if (width < spec.minWidth || height < spec.minHeight) {
    return { ok: false, message: `The image is ${width} × ${height} pixels. A ${spec.label.toLowerCase()} needs at least ${spec.minWidth} × ${spec.minHeight}.` };
  }

  try {
    const qualities = kind === "logo" ? [90, 80, 70] : [82, 72, 62];
    let full: { data: Buffer; info: OutputInfo } | null = null;
    for (const quality of qualities) {
      const out = await sharp(data, input)
        .rotate()
        .resize({ width: spec.maxWidth, height: spec.maxHeight, fit: "inside", withoutEnlargement: true })
        .toColourspace("srgb")
        .webp({ quality, alphaQuality: 100, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      full = out;
      if (out.data.length <= spec.maxOutputBytes) break;
    }
    if (!full || full.data.length > spec.maxOutputBytes) {
      return { ok: false, message: `After optimisation the image is still larger than ${formatBytes(spec.maxOutputBytes)}. Use a simpler or smaller image.` };
    }
    const thumb = await sharp(full.data)
      .resize({ width: MEDIA_THUMB_EDGE, height: MEDIA_THUMB_EDGE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 75, alphaQuality: 90, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    const info = (o: { data: Buffer; info: OutputInfo }): MediaFileInfo => ({ type: "image/webp", bytes: o.data.length, width: o.info.width, height: o.info.height });
    return {
      ok: true,
      image: {
        original: { type, bytes: data.length, width, height },
        full: { data: full.data, info: info(full) },
        thumb: { data: thumb.data, info: info(thumb) },
        contentHash: createHash("sha256").update(full.data).digest("hex"),
      },
    };
  } catch {
    return { ok: false, message: "The image could not be processed. It may be damaged." };
  }
}

/** A display name for the original file: no path, no control characters, bounded. */
export function cleanFileName(name: string, max = 120): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").replace(/\s+/g, " ").trim();
  return (cleaned || "image").slice(0, max);
}
