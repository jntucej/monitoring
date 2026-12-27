"use server";

/**
 * src/lib/faculty/ocr-extraction.ts
 * OCR/text extraction helper for faculty AI evidence files.
 *
 * Reuses existing host infrastructure (pdftotext + tesseract via
 * src/lib/tpo/ocr.ts). No new npm dependencies.
 *
 * Supported input types: image/jpeg, image/png, image/webp, application/pdf,
 * application/vnd.ms-excel, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,
 * text/csv
 *
 * For PDFs: pdftotext for text-based, pdftoppm + tesseract for scanned.
 * For images: tesseract OCR directly.
 * For CSV/Excel: raw text read (Excel parsing left as raw bytes preview;
 *   faculty confirms/edits before execution).
 */

import { readFile, writeFile, rm } from "fs/promises";
import { mkdtemp } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { extractPdfText, normalizeText } from "@/lib/tpo/ocr";

interface ExtractionResult {
  text: string;
  method: "pdf_text" | "ocr_scanned" | "image_ocr" | "raw_text" | "csv_raw";
  pages: number;
  confidence: number;
  sourcePages: Array<{ page: number; excerpt: string }>;
}

/**
 * Extract text from an uploaded evidence file.
 * Returns normalized text plus source page references where available.
 */
export async function extractEvidenceText(
  fileBuffer: Buffer,
  mimeType: string,
  fileName: string,
): Promise<ExtractionResult> {
  const isPdf = mimeType === "application/pdf";
  const isImage =
    mimeType === "image/jpeg" ||
    mimeType === "image/png" ||
    mimeType === "image/webp";
  const isCsv = mimeType === "text/csv";
  const isExcel =
    mimeType === "application/vnd.ms-excel" ||
    mimeType ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  // ── PDF ──
  if (isPdf) {
    const dir = await mkdtemp(join(tmpdir(), "cejos-ocr-"));
    const pdfPath = join(dir, "input.pdf");
    await writeFile(pdfPath, fileBuffer);
    try {
      const result = await extractPdfText(pdfPath);
      const normalized = normalizeText(result.text);
      return {
        text: normalized,
        method: result.method,
        pages: result.pages,
        confidence: result.confidence,
        sourcePages: result.pages > 0
          ? Array.from({ length: result.pages }, (_, i) => ({
              page: i + 1,
              excerpt: normalized
                .split(/\n\n/)
                .slice(i, i + 1)
                .join("")
                .slice(0, 200),
            }))
          : [],
      };
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }

  // ── Image ──
  if (isImage) {
    const dir = await mkdtemp(join(tmpdir(), "cejos-ocr-"));
    const imgPath = join(dir, `input${mimeType === "image/png" ? ".png" : ".jpg"}`);
    await writeFile(imgPath, fileBuffer);
    try {
      // Use tesseract directly on the image file (single page, psm 6)
      const { execFile } = await import("child_process");
      const { promisify } = await import("util");
      const execFileAsync = promisify(execFile);
      const { stdout } = await execFileAsync(
        "tesseract",
        [imgPath, "stdout", "-l", "eng", "--psm", "6"],
        { maxBuffer: 10 * 1024 * 1024 },
      );
      const normalized = normalizeText(stdout);
      return {
        text: normalized,
        method: "image_ocr",
        pages: 1,
        confidence: 0.7,
        sourcePages: [{ page: 1, excerpt: normalized.slice(0, 200) }],
      };
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }

  // ── CSV ──
  if (isCsv) {
    const text = fileBuffer.toString("utf-8");
    const normalized = normalizeText(text);
    const lines = normalized.split(/\n/).filter(Boolean);
    return {
      text: normalized,
      method: "csv_raw",
      pages: 1,
      confidence: 1.0,
      sourcePages: [{ page: 1, excerpt: lines.slice(0, 5).join(" | ") }],
    };
  }

  // ── Excel ──
  if (isExcel) {
    // Excel files are binary; we cannot parse without a library.
    // Store a raw preview and let faculty confirm/enter marks manually.
    const preview = fileBuffer.slice(0, 2000).toString("latin1");
    return {
      text: `Excel file: ${fileName}\nRaw preview (first 2000 bytes):\n${preview}`,
      method: "raw_text",
      pages: 1,
      confidence: 0.3,
      sourcePages: [{ page: 1, excerpt: `Excel file: ${fileName}` }],
    };
  }

  // ── Fallback: raw text ──
  const text = fileBuffer.toString("utf-8");
  const normalized = normalizeText(text);
  return {
    text: normalized,
    method: "raw_text",
    pages: 1,
    confidence: 0.5,
    sourcePages: [{ page: 1, excerpt: normalized.slice(0, 200) }],
  };
}
