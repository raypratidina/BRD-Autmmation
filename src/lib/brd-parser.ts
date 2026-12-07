import { pathToFileURL } from "node:url";
import path from "node:path";
import type { BrdVisual } from "./engine/types";
export interface ParsedBrdResult {
  text: string;
  pageCount: number;
  visuals: BrdVisual[];
  warnings: string[];
}
export class BrdInputError extends Error {}
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_PDF_PAGES = 30;
const MAX_VISUALS = 30;

function cleanDocumentText(raw: string): string {
  // Keep repeated requirements; repetition is not reliable evidence of a PDF footer.
  return raw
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
async function imageVisual(buffer: Buffer, source: string): Promise<BrdVisual> {
  const { loadImage, createCanvas } = await import("@napi-rs/canvas");
  const image = await loadImage(buffer);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  return {
    source,
    width,
    height,
    dataUrl: `data:image/jpeg;base64,${canvas.toBuffer("image/jpeg", 85).toString("base64")}`,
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
  if (/\.(md|txt)$/.test(lower)) {
    const raw = fileBuffer.toString("utf-8");
    const visuals: BrdVisual[] = [];
    const embedded =
      /!\[[^\]]*\]\((data:image\/(?:png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+))\)/g;
    let match: RegExpExecArray | null;
    while ((match = embedded.exec(raw))) {
      if (visuals.length >= MAX_VISUALS)
        throw new BrdInputError(
          "Maksimal 30 gambar per BRD. Pisahkan dokumen menjadi beberapa bagian.",
        );
      visuals.push(
        await imageVisual(
          Buffer.from(match[2].replace(/\s/g, ""), "base64"),
          `Gambar Markdown ${visuals.length + 1}`,
        ),
      );
    }
    const warnings =
      /!\[[^\]]*\]\((?!data:)[^)]+\)/.test(raw) || /<img\b/i.test(raw)
        ? [
            "Gambar bertautan/HTML pada Markdown belum disertakan. Gunakan gambar base64, PDF, DOCX, atau unggah wireframe PNG/JPG agar terbaca Vision.",
          ]
        : [];
    const text = cleanDocumentText(
      raw.replace(embedded, "[Wireframe terlampir]"),
    );
    return {
      text,
      visuals,
      warnings,
      pageCount: Math.max(1, Math.ceil(text.split(/\s+/).length / 400)),
    };
  }
  if (/\.(png|jpe?g|webp)$/.test(lower))
    return {
      text: "",
      visuals: [await imageVisual(fileBuffer, fileName)],
      pageCount: 1,
      warnings: [],
    };
  if (lower.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const visuals: BrdVisual[] = [];
    const html = await mammoth.convertToHtml(
      { buffer: fileBuffer },
      {
        convertImage: mammoth.images.imgElement(async (image) => {
          if (visuals.length >= MAX_VISUALS)
            throw new BrdInputError("Maksimal 30 gambar per DOCX.");
          const visual = await imageVisual(
            await image.read(),
            `Gambar DOCX ${visuals.length + 1}`,
          );
          visuals.push(visual);
          return { src: visual.dataUrl };
        }),
      },
    );
    const raw = await mammoth.extractRawText({ buffer: fileBuffer });
    const text = cleanDocumentText(raw.value);
    return {
      text,
      visuals,
      warnings: html.messages.map((message) => message.message),
      pageCount: Math.max(1, Math.ceil(text.split(/\s+/).length / 400)),
    };
  }
  if (lower.endsWith(".pdf")) {
    // Render full pages to preserve raster wireframes, vector shapes, labels and their hierarchy.
    const canvasModule = await import("@napi-rs/canvas");
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    // PDF.js is externalized. Resolve its worker and font assets at runtime:
    // Webpack must not convert the ESM worker into a CommonJS require.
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
          `PDF maksimal ${MAX_PDF_PAGES} halaman per proses. Pisahkan file agar seluruh wireframe tetap dianalisis.`,
        );
      const pages: string[] = [];
      const visuals: BrdVisual[] = [];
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
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(2, 1600 / Math.max(base.width, base.height)),
        });
        const canvas = canvasModule.createCanvas(
          Math.ceil(viewport.width),
          Math.ceil(viewport.height),
        );
        await page.render({
          canvas: canvas as unknown as HTMLCanvasElement,
          canvasContext: canvas.getContext(
            "2d",
          ) as unknown as CanvasRenderingContext2D,
          viewport,
        }).promise;
        visuals.push({
          source: `Halaman PDF ${pageNumber}`,
          width: canvas.width,
          height: canvas.height,
          dataUrl: `data:image/jpeg;base64,${canvas.toBuffer("image/jpeg", 85).toString("base64")}`,
        });
        page.cleanup();
      }
      return {
        text: cleanDocumentText(pages.join("\n\n")),
        pageCount: pdf.numPages,
        visuals,
        warnings: [],
      };
    } finally {
      await task.destroy();
    }
  }
  throw new BrdInputError(
    "Gunakan PDF, DOCX, Markdown, TXT, PNG, JPG, atau WebP.",
  );
}
