export const NO_READABLE_TEXT =
  "Dokumen tidak memiliki teks yang dapat dibaca. Gunakan PDF dengan lapisan teks, DOCX, Markdown, atau TXT. Gambar dan PDF hasil scan tidak diproses.";

/** Remove image markup and payloads without fetching, decoding, OCR or Vision. */
export function stripImageContent(raw: string): string {
  const imageReferences = new Set<string>();
  const normalizeReference = (value: string) =>
    value.trim().replace(/\s+/g, " ").toLowerCase();
  for (const match of raw.matchAll(/!\[([^\]]*)\]\[([^\]]*)\]/g))
    imageReferences.add(normalizeReference(match[2] || match[1]));
  for (const match of raw.matchAll(/!\[([^\]]+)\](?![([])/g))
    imageReferences.add(normalizeReference(match[1]));
  return raw
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg\s*>/gi, "")
    .replace(/<picture\b[^>]*>[\s\S]*?<\/picture\s*>/gi, "")
    .replace(/<\/?img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi, "")
    .replace(/!\[[^\]]*\]\((?:[^()\\]|\\.|\([^()]*\))*\)/g, "")
    .replace(/!\[[^\]]*\]\[[^\]]*\]/g, "")
    .replace(/!\[[^\]]*\](?![([])/g, "")
    .split("\n")
    .filter((line) => {
      const match = line.match(/^\s{0,3}\[([^\]]+)\]:/);
      return !match || !imageReferences.has(normalizeReference(match[1]));
    })
    .join("\n")
    .replace(/data:image\/[a-z0-9.+-]+(?:;[a-z0-9=+._-]+)*,[^\s"'<>)]*/gi, "")
    .trim();
}
