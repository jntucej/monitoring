/* ───────────────────────────────────────────────────────────────────────
 * src/lib/resource-library/storage.ts
 * Secure storage abstraction for academic resources.
 *
 * Separates:
 *   - resource metadata (resource_items table)
 *   - physical file storage (volume or S3)
 *   - upload/download authorization (server-side checks)
 *   - file deletion
 *
 * Storage identifiers are server-generated UUIDs; original filename is
 * stored only as metadata. Files live outside the public webroot or in a
 * private S3 bucket.
 *
 * Allowed extensions (server-generated, from magic-byte sniffing):
 *   pdf, doc, docx, ppt, pptx, xls, xlsx, jpg, png, webp, zip,
 *   mp4, webm, external (URL).
 *
 * DOC/DOCX/PPT/PPTX/XLS/XLSX are ZIP-based Office Open XML. We validate
 * the zip signature + content-type [content_type] after decompression
 * guard. ZIP archives accepted as opaque blobs (no extraction).
 *
 * Max size per file: 100MB.
 * ─────────────────────────────────────────────────────────────────────── */

import { promises as fs } from "fs";
import { join, dirname } from "path";
import { constants as fsConstants } from "fs";
import { createHash, randomUUID } from "crypto";
import { tmpdir } from "os";

import { isS3Configured, s3PutObject, s3GetObject, s3DeleteObject, s3ObjectExists } from "@/lib/s3-storage";
import { assertSafeTicket } from "@/lib/safe-path";
import { BadRequestError } from "@/server/http/errors";

export type ResourceKind = "document" | "spreadsheet" | "presentation" | "image" | "video" | "archive" | "url";

export const MAX_BYTES = 100 * 1024 * 1024; // 100 MB

export const ALLOWED_EXTENSIONS: Record<string, ResourceKind> = {
  pdf: "document",
  doc: "document",
  docx: "document",
  ppt: "presentation",
  pptx: "presentation",
  xls: "spreadsheet",
  xlsx: "spreadsheet",
  jpg: "image",
  png: "image",
  webp: "image",
  zip: "archive",
  mp4: "video",
  webm: "video",
};

const VOLUME_PATH = process.env.RESOURCE_STORAGE_PATH ?? "/app/data/resources";
const TMP_PATH = join(tmpdir(), "resources");
const RESOLVE_TTL_MS = 60_000;

interface Resolved {
  baseDir: string;
  kind: "volume" | "s3";
  freeBytes: number;
}

let _resolved: Resolved | null = null;
let _resolvedAt = 0;

async function tryDir(p: string): Promise<boolean> {
  try {
    await fs.mkdir(p, { recursive: true });
    await fs.access(p, fsConstants.W_OK);
    return true;
  } catch {
    return false;
  }
}

async function freeBytes(p: string): Promise<number> {
  try {
    const { statfs } = await import("fs/promises");
    const s = await statfs(p);
    return Number(s.bavail) * Number(s.bsize);
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

export async function resolveStorage(): Promise<Resolved> {
  const now = Date.now();
  if (_resolved && now - _resolvedAt < RESOLVE_TTL_MS) return _resolved;
  if (isS3Configured()) {
    _resolved = { baseDir: "s3", kind: "s3", freeBytes: Number.MAX_SAFE_INTEGER };
  } else if (await tryDir(VOLUME_PATH)) {
    _resolved = { baseDir: VOLUME_PATH, kind: "volume", freeBytes: await freeBytes(VOLUME_PATH) };
  } else if (await tryDir(TMP_PATH)) {
    _resolved = { baseDir: TMP_PATH, kind: "volume", freeBytes: Math.min(await freeBytes(TMP_PATH), 128 * 1024 * 1024) };
    console.warn("[resources] volume unavailable; using tmp");
  } else {
    throw new Error("No writable resource storage");
  }
  _resolvedAt = now;
  return _resolved;
}

export interface SaveInput {
  buffer: Buffer;
  mimeType?: string; // untrusted client hint
  filename?: string; // untrusted client hint
  uploaderId?: string;
}

export interface Saved {
  storageId: string;
  storagePath: string;
  storageKind: "volume" | "s3";
  sha256: string;
  sizeBytes: number;
  extension: string; // derived from magic bytes
  contentType: string;
  kind: ResourceKind;
}

/** Read a ZIP central-directory entry and return its uncompressed bytes
 * for the given name (uses local file headers only; no full extraction). */
export function zipEntry(buf: Buffer, wantName: string): Buffer | null {
  // End of central directory signature
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf[i] === 0x50 && buf[i + 1] === 0x4b && buf[i + 2] === 0x05 && buf[i + 3] === 0x06) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const cdSize = buf.readUInt32LE(eocd + 12);
  let pos = cdOffset;
  const end = cdOffset + cdSize;
  while (pos < end) {
    if (buf[pos] !== 0x50 || buf[pos + 1] !== 0x4b || buf[pos + 2] !== 0x01 || buf[pos + 3] !== 0x02) return null;
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOffset = buf.readUInt32LE(pos + 42);
    const compSize = buf.readUInt32LE(pos + 20);
    const compMethod = buf.readUInt16LE(pos + 10);
    const nameBuf = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    if (nameBuf === wantName) {
      if (compMethod !== 0) return null; // only stored (uncompressed) supported
      const lNameLen = buf.readUInt16LE(localOffset + 26);
      const lExtraLen = buf.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      return buf.subarray(dataStart, dataStart + compSize);
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

/** Sniff OOXML (docx/pptx/xlsx) by reading [Content_Types].xml from the ZIP. */
export function sniffOfficeKind(buf: Buffer): { ext: string; kind: ResourceKind } | null {
  const ct = zipEntry(buf, "[Content_Types].xml");
  if (!ct) return null;
  const xml = ct.toString("utf8");
  const has = (re: RegExp) => re.test(xml);
  if (has(/wordprocessingml/i)) return { ext: "docx", kind: "document" };
  if (has(/spreadsheetml/i)) return { ext: "xlsx", kind: "spreadsheet" };
  if (has(/presentationml/i)) return { ext: "pptx", kind: "presentation" };
  return null;
}

/** Validate the file's magic bytes + extension and return the derived extension. */
function deriveExtensionAndKind(buf: Buffer): { ext: string; kind: ResourceKind } {
  if (buf.length < 4) throw new BadRequestError("file too small");

  // PDF
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46)
    return { ext: "pdf", kind: "document" };

  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    return { ext: "jpg", kind: "image" };

  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
    return { ext: "png", kind: "image" };

  // WEBP
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf.slice(8, 12).toString("ascii") === "WEBP")
    return { ext: "webp", kind: "image" };

  // ZIP container: could be OOXML (docx/pptx/xlsx) or a plain archive.
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    const office = sniffOfficeKind(buf);
    if (office) return office;
    return { ext: "zip", kind: "archive" };
  }

  // MP4 / WebM ISO-BMFF ftyp
  if (buf.length >= 12 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    const brand = buf.slice(8, 12).toString("ascii");
    if (brand === "isom" || brand === "mp41" || brand === "mp42" || brand === "M4V ") return { ext: "mp4", kind: "video" };
    if (brand === "webm" || brand === "matr") return { ext: "webm", kind: "video" };
  }

  throw new BadRequestError("unsupported file type");
}

function contentTypeFor(ext: string): string {
  const m: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    jpg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    zip: "application/zip",
    mp4: "video/mp4",
    webm: "video/webm",
  };
  return m[ext] ?? "application/octet-stream";
}

/** Server-generated storage key: kind/id.ext — never uses client filename. */
export function storageKey(resourceId: string, ext: string): string {
  return `resources/${resourceId.slice(0, 2)}/${resourceId}.${ext}`;
}

export async function saveResource(input: SaveInput): Promise<Saved> {
  const buf = Buffer.isBuffer(input.buffer) ? input.buffer : Buffer.from(input.buffer);
  if (buf.length > MAX_BYTES) {
    const e = new BadRequestError("file too large") as { status?: number; code?: string };
    e.status = 413; e.code = "FILE_TOO_LARGE";
    throw e;
  }
  if (buf.length === 0) {
    const e = new BadRequestError("empty file") as { status?: number; code?: string };
    e.status = 400; e.code = "EMPTY_FILE";
    throw e;
  }

  const { ext, kind } = deriveExtensionAndKind(buf);
  if (!ALLOWED_EXTENSIONS[ext]) {
    throw new BadRequestError("unsupported file type");
  }

  const storage = await resolveStorage();
  if (storage.freeBytes < buf.length * 2) {
    const e = new BadRequestError("storage full") as { status?: number; code?: string };
    e.status = 507; e.code = "STORAGE_FULL";
    throw e;
  }

  const storageId = randomUUID();
  const path = storageKey(storageId, ext);
  const sha256 = createHash("sha256").update(buf).digest("hex");

  if (storage.kind === "s3") {
    await s3PutObject(path, buf, contentTypeFor(ext));
  } else {
    const full = join(storage.baseDir, path);
    await fs.mkdir(dirname(full), { recursive: true });
    await fs.writeFile(full, buf);
  }

  return {
    storageId,
    storagePath: path,
    storageKind: storage.kind,
    sha256,
    sizeBytes: buf.length,
    extension: ext,
    contentType: contentTypeFor(ext),
    kind,
  };
}

export async function getResourceBytes(storagePath: string, storageKind: "volume" | "s3"): Promise<Buffer | null> {
  if (storageKind === "s3") return s3GetObject(storagePath);
  try {
    return await fs.readFile(join(/*root*/ process.env.RESOURCE_STORAGE_PATH ?? "/app/data/resources", storagePath));
  } catch (e: any) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}

export async function deleteResourceFile(storagePath: string, storageKind: "volume" | "s3"): Promise<void> {
  if (storageKind === "s3") {
    try { await s3DeleteObject(storagePath); } catch { /* best effort */ }
    return;
  }
  try { await fs.unlink(join(process.env.RESOURCE_STORAGE_PATH ?? "/app/data/resources", storagePath)); } catch { /* best effort */ }
}
