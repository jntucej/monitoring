// src/lib/tpo/ocr.ts
// PDF text extraction using existing host infrastructure: pdftotext for
// text-based PDFs, pdftoppm + tesseract for scanned PDFs. No npm deps added.
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";

const execFileAsync = promisify(execFile);

// ── Text normalization stage ─────────────────────────────────────────
export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\f/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[‐‐‑‒–—]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\n]/g, "")
    .trim();
}

export interface PageRef {
  page: number;
  start: number;
  end: number;
  excerpt: string;
}

// ── Source-page reference extraction ─────────────────────────────────
// pdftotext with -layout separates pages by form feed. We record
// page number + character offsets so extraction fields can cite
// their source page. Never fabricate refs; only emit what we can locate.
export function splitPages(text: string): { page: number; text: string }[] {
  const pages = text.split(/\f/);
  const out: { page: number; text: string }[] = [];
  pages.forEach((t, i) => {
    out.push({ page: i + 1, text: t });
  });
  return out;
}

export function findSourcePages(text: string, keyword: string): PageRef[] {
  const pages = splitPages(text);
  const refs: PageRef[] = [];
  pages.forEach((p) => {
    const idx = p.text.toLowerCase().indexOf(keyword.toLowerCase());
    if (idx >= 0) {
      refs.push({
        page: p.page,
        start: idx,
        end: idx + keyword.length,
        excerpt: p.text.slice(Math.max(0, idx - 40), idx + keyword.length + 40).trim(),
      });
    }
  });
  return refs;
}

async function textPdf(filePath: string): Promise<string> {
  const { stdout } = await execFileAsync("pdftotext", ["-layout", filePath, "-"]);
  return stdout;
}

async function ocrScanned(filePath: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "tpo-ocr-"));
  try {
    await execFileAsync("pdftoppm", ["-r", "200", "-png", filePath, join(dir, "page")]);
    const pages = require("fs").readdirSync(dir).filter((f: string) => f.endsWith(".png")).sort();
    const out: string[] = [];
    for (const p of pages) {
      try {
        const { stdout } = await execFileAsync("tesseract", [join(dir, p), "stdout", "-l", "eng", "--psm", "6"], { maxBuffer: 10 * 1024 * 1024 });
        out.push(stdout);
      } catch { /* skip unreadable page */ }
    }
    return out.join("\n");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export interface OcrResult {
  text: string;
  method: "pdf_text" | "ocr_scanned";
  pages: number;
  confidence: number; // 0..1 heuristic
}

export async function extractPdfText(filePath: string): Promise<OcrResult> {
  // First try text-based extraction
  let text = "";
  try {
    text = await textPdf(filePath);
  } catch { /* not a readable PDF or no text layer */ }

  if (text.trim().length > 50) {
    return { text, method: "pdf_text", pages: text.split(/\f/).length, confidence: Math.min(1, 0.85 + text.length / 100000) };
  }

  // Fallback: OCR the scanned pages
  const ocrText = await ocrScanned(filePath);
  return { text: ocrText, method: "ocr_scanned", pages: ocrText.split(/\f/).length, confidence: 0.6 };
}
