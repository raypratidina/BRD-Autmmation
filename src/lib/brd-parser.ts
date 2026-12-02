export interface ParsedBrdResult {
  text: string;
  pageCount: number;
}

/**
 * Normalizes extracted text and removes repeated PDF headers/footers & page numbers
 * to save LLM tokens while preserving 100% of requirement content.
 */
function cleanDocumentText(raw: string): string {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");

  // Count short lines that repeat many times (likely running headers/footers in PDFs)
  const freq = new Map<string, number>();
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length >= 4 && trimmed.length <= 80) {
      freq.set(trimmed, (freq.get(trimmed) || 0) + 1);
    }
  }

  const cleanedLines = lines.filter((line) => {
    const t = line.trim();
    if (!t) return true;
    // Strip standalone page numbers like "Page 1 of 10", "Halaman 2", "- 3 -"
    if (/^(?:page|hal(?:aman)?)\s*\d+(?:\s*(?:of|dari|\/)\s*\d+)?$/i.test(t)) return false;
    if (/^[-–—]?\s*\d{1,3}\s*[-–—]?$/.test(t)) return false;
    // Strip boilerplate lines repeated 4+ times across pages
    if ((freq.get(t) || 0) >= 4 && !t.startsWith("-") && !t.startsWith("*")) return false;
    return true;
  });

  return cleanedLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function parseBrdFile(
  fileBuffer: Buffer,
  fileName: string
): Promise<ParsedBrdResult> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".md") || lower.endsWith(".txt")) {
    const text = cleanDocumentText(fileBuffer.toString("utf-8"));
    const words = text ? text.split(/\s+/).length : 0;
    return {
      text,
      pageCount: Math.max(1, Math.ceil(words / 400)),
    };
  }

  if (lower.endsWith(".pdf")) {
    // Dynamic import to avoid Next.js bundling test fixtures inside pdf-parse
    const pdfParse = (await import("pdf-parse")).default;
    const data = await pdfParse(fileBuffer);
    return {
      text: cleanDocumentText(data.text),
      pageCount: data.numpages || 1,
    };
  }

  throw new Error("Format file tidak didukung. Gunakan file .pdf atau .md");
}
