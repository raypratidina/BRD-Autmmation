import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { createCanvas } from "@napi-rs/canvas";
import {
  parseBrdFile,
  MAX_PDF_PAGES,
  MAX_FILE_BYTES,
} from "../src/lib/brd-parser";
import { stripImageContent } from "../src/lib/engine/text-only";

test("PDF parser extracts the text layer and ignores image-only content", async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText("BRD Aplikasi Android", { x: 40, y: 800, size: 16, font });
  page.drawRectangle({
    x: 180,
    y: 140,
    width: 234,
    height: 520,
    color: rgb(1, 0.85, 0.1),
  });
  const imageCanvas = createCanvas(390, 700);
  const context = imageCanvas.getContext("2d");
  context.fillStyle = "black";
  context.font = "24px sans-serif";
  context.fillText("IMAGE_ONLY_SECRET", 10, 50);
  const image = await pdf.embedPng(imageCanvas.toBuffer("image/png"));
  page.drawImage(image, { x: 180, y: 140, width: 234, height: 420 });
  const parsed = await parseBrdFile(Buffer.from(await pdf.save()), "mixed.pdf");
  assert.match(parsed.text, /BRD Aplikasi Android/);
  assert.doesNotMatch(parsed.text, /IMAGE_ONLY_SECRET/);
  assert.equal(parsed.pageCount, 1);
  assert.equal(Object.hasOwn(parsed, "visuals"), false);
});
test("image-only scanned PDFs are rejected without OCR", async () => {
  const canvas = createCanvas(390, 700);
  const context = canvas.getContext("2d");
  context.fillStyle = "black";
  context.font = "24px sans-serif";
  context.fillText("IMAGE_ONLY_SECRET", 10, 50);
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(canvas.toBuffer("image/png"));
  const page = pdf.addPage([390, 700]);
  page.drawImage(image, { x: 0, y: 0, width: 390, height: 700 });
  await assert.rejects(
    parseBrdFile(Buffer.from(await pdf.save()), "scan.pdf"),
    /tidak memiliki teks/,
  );
});
test("Markdown images, reference definitions, SVG and embedded payloads are discarded", async () => {
  const raw =
    '# Android\nNasabah mengisi nama.\n![rahasia](data:image/png;base64,SECRETPAYLOAD)\n![Foto][img]\n[img]: https://example.com/secret-image.png\n<img src="data:image/png;base64,HTMLPAYLOAD" alt="rahasia">\n<svg><text>SVGSECRET</text></svg>\n[Dokumentasi](https://example.com/docs)';
  const parsed = await parseBrdFile(Buffer.from(raw), "brd.md");
  assert.match(parsed.text, /Nasabah mengisi nama/);
  assert.match(parsed.text, /\[Dokumentasi\]\(https:\/\/example.com\/docs\)/);
  assert.doesNotMatch(
    parsed.text,
    /SECRETPAYLOAD|HTMLPAYLOAD|SVGSECRET|secret-image|data:image|<img|rahasia/,
  );
  assert.equal(
    stripImageContent("Halo ![foto](https://example.com/a(b).png) dunia"),
    "Halo  dunia",
  );
  assert.equal(Object.hasOwn(parsed, "visuals"), false);
});
test("standalone image uploads and image-only Markdown are rejected", async () => {
  for (const extension of ["png", "jpg", "jpeg", "webp"])
    await assert.rejects(
      parseBrdFile(Buffer.from("image-not-decoded"), `upload.${extension}`),
      /File gambar tidak didukung/,
    );
  await assert.rejects(
    parseBrdFile(
      Buffer.from("![gambar](data:image/png;base64,IMAGEDATA)"),
      "image.md",
    ),
    /tidak memiliki teks/,
  );
});
test("text-only document limits remain explicit", async () => {
  const pdf = await PDFDocument.create();
  for (let i = 0; i <= MAX_PDF_PAGES; i++) pdf.addPage();
  await assert.rejects(
    parseBrdFile(Buffer.from(await pdf.save()), "long.pdf"),
    /maksimal 30 halaman/,
  );
  await assert.rejects(
    parseBrdFile(Buffer.alloc(MAX_FILE_BYTES + 1), "large.pdf"),
    /20 MB/,
  );
  await assert.rejects(
    parseBrdFile(Buffer.from("data"), "legacy.doc"),
    /Mode teks saja/,
  );
});
test("DOCX uses only text and ignores embedded images", async () => {
  const { createDocxFixture } = await import("./docx-fixture");
  const parsed = await parseBrdFile(
    await createDocxFixture(),
    "with-image.docx",
  );
  assert.match(parsed.text, /BRD Aplikasi Android/);
  assert.doesNotMatch(parsed.text, /IMAGE_ONLY_SECRET|data:image/);
  assert.equal(Object.hasOwn(parsed, "visuals"), false);
  await assert.rejects(
    parseBrdFile(await createDocxFixture(false), "image-only.docx"),
    /tidak memiliki teks/,
  );
});
