import { pathToFileURL } from "node:url";
import path from "node:path";
import { NO_READABLE_TEXT, stripImageContent } from "./engine/text-only";
import {
  readDoclingText,
  DoclingUnavailableError,
  DoclingInputError,
} from "./docling-client";
export interface ParsedBrdResult {
  text: string;
  pageCount: number;
  warnings: string[];
  parser: "docling" | "builtin";
  parserVersion?: string;
}
export class BrdInputError extends Error {}
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_PDF_PAGES = 30;
function cleanDocumentText(raw: string): string {
  return stripImageContent(raw)
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter(
      (line) =>
        !/^(?:page|hal(?:aman)?)\s*\d+(?:\s*(?:of|dari|\/)\s*\d+)?$/i.test(
          line.trim(),
        ),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
function textResult(
  raw: string,
  pageCount?: number,
  warnings: string[] = [],
  parser: "docling" | "builtin" = "builtin",
  parserVersion?: string,
): ParsedBrdResult {
  const text = cleanDocumentText(raw);
  if (!text) throw new BrdInputError(NO_READABLE_TEXT);
  return {
    text,
    pageCount:
      pageCount ?? Math.max(1, Math.ceil(text.split(/\s+/).length / 400)),
    warnings,
    parser,
    parserVersion,
  };
}
export async function parseBrdFile(
  fileBuffer: Buffer,
  fileName: string,
): Promise<ParsedBrdResult> {
  if (!fileBuffer.length) throw new BrdInputError("File BRD kosong.");
  if (fileBuffer.length > MAX_FILE_BYTES)
    throw new BrdInputError("Ukuran file maksimal 20 MB.");
  const lower = fileName.toLowerCase();
  if (/\.(md|txt)$/.test(lower))
    return textResult(fileBuffer.toString("utf-8"));
  const warnings: string[] = [];
  if (/\.(pdf|docx)$/.test(lower)) {
    const mode = process.env.BRD_PARSER || "auto";
    if (!["auto", "docling", "builtin"].includes(mode))
      throw new Error("BRD_PARSER harus auto, docling, atau builtin.");
    if (mode !== "builtin") {
      try {
        const result = await readDoclingText(fileBuffer, fileName);
        return textResult(
          result.text,
          result.pageCount,
          result.warnings,
          "docling",
          result.version,
        );
      } catch (error) {
        if (error instanceof DoclingInputError)
          throw new BrdInputError(error.message);
        if (!(error instanceof DoclingUnavailableError) || mode === "docling")
          throw error;
        warnings.push(
          "Docling belum tersedia; dokumen dibaca dengan parser teks bawaan, tanpa OCR atau analisis gambar.",
        );
      }
    }
  }
  if (lower.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    // extractRawText reads document text only; embedded images are never converted or opened.
    const raw = await mammoth.extractRawText({ buffer: fileBuffer });
    return textResult(raw.value, undefined, [
      ...warnings,
      ...raw.messages.map((message) => message.message),
    ]);
  }
  if (lower.endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const pdfRoot = path.join(process.cwd(), "node_modules", "pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
      path.join(pdfRoot, "legacy", "build", "pdf.worker.mjs"),
    ).href;
    const task = pdfjs.getDocument({
      data: new Uint8Array(fileBuffer),
      useSystemFonts: true,
      standardFontDataUrl: path.join(pdfRoot, "standard_fonts/"),
      cMapUrl: path.join(pdfRoot, "cmaps/"),
      cMapPacked: true,
    });
    try {
      const pdf = await task.promise;
      if (pdf.numPages > MAX_PDF_PAGES)
        throw new BrdInputError(
          `PDF maksimal ${MAX_PDF_PAGES} halaman per proses. Pisahkan file agar seluruh teks dapat diproses.`,
        );
      const pages: string[] = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        pages.push(
          content.items
            .map((item) =>
              "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
            )
            .join(""),
        );
        page.cleanup();
      }
      return textResult(pages.join("\n\n"), pdf.numPages, warnings);
    } finally {
      await task.destroy();
    }
  }
  throw new BrdInputError(
    "Mode teks saja menerima PDF, DOCX, Markdown (.md), dan TXT. File gambar tidak didukung.",
  );
}
