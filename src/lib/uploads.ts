import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB
export const UPLOADS_ROOT = path.resolve(process.cwd(), "uploads");

export class UploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadError";
  }
}

export type SupportedImageMime = "image/jpeg" | "image/png";

export function detectImageMimeFromBytes(
  bytes: Uint8Array,
): SupportedImageMime | null {
  // JPEG magic bytes: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  return null;
}

export async function saveValidatedSubmissionImage(
  file: File,
  uploadsDir = UPLOADS_ROOT,
): Promise<string> {
  if (file.size === 0) {
    throw new UploadError("الملف المرفق فارغ");
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadError("حجم الصورة يتجاوز الحد الأقصى المسموح (5 ميجابايت)");
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new UploadError("حجم الصورة يتجاوز الحد الأقصى المسموح (5 ميجابايت)");
  }

  const mime = detectImageMimeFromBytes(buffer);
  if (!mime) {
    throw new UploadError("نوع الملف غير مدعوم؛ يُسمح بصور JPG وPNG فقط");
  }

  const ext = mime === "image/png" ? "png" : "jpg";
  const fileName = `${crypto.randomUUID()}.${ext}`;

  await fs.mkdir(uploadsDir, { recursive: true });
  const fullPath = path.join(uploadsDir, fileName);
  await fs.writeFile(fullPath, buffer);

  // Store only the safe relative filename in DB
  return fileName;
}

export async function deleteUploadedFileQuietly(
  relativeFileName: string | null | undefined,
  uploadsDir = UPLOADS_ROOT,
): Promise<void> {
  if (!relativeFileName) {
    return;
  }
  const safeName = path.basename(relativeFileName);
  if (safeName !== relativeFileName) {
    return;
  }
  try {
    await fs.unlink(path.join(uploadsDir, safeName));
  } catch {
    // Ignore missing file on cleanup
  }
}

export async function readUploadedImage(
  relativeFileName: string,
  uploadsDir = UPLOADS_ROOT,
): Promise<{ buffer: Buffer; mime: SupportedImageMime } | null> {
  const safeName = path.basename(relativeFileName);
  if (!safeName || safeName !== relativeFileName) {
    return null;
  }

  const fullPath = path.join(uploadsDir, safeName);
  try {
    const buffer = await fs.readFile(fullPath);
    const mime = detectImageMimeFromBytes(buffer);
    if (!mime) {
      return null;
    }
    return { buffer, mime };
  } catch {
    return null;
  }
}
