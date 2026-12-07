import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { createCanvas } from "@napi-rs/canvas";
import {
  parseBrdFile,
  MAX_PDF_PAGES,
  MAX_FILE_BYTES,
} from "../src/lib/brd-parser";

test("PDF parser renders vector wireframes as images while preserving text", async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText("BRD Aplikasi Android", { x: 40, y: 800, size: 16, font });
  page.drawRectangle({
    x: 180,
    y: 140,
    width: 234,
    height: 520,
    borderColor: rgb(0.1, 0.2, 0.3),
    borderWidth: 3,
  });
  page.drawText("Beranda", { x: 200, y: 620, font, size: 18 });
  page.drawRectangle({
    x: 190,
    y: 160,
    width: 214,
    height: 40,
    color: rgb(1, 0.86, 0.12),
  });
  const parsed = await parseBrdFile(
    Buffer.from(await pdf.save()),
    "vector-wireframe.pdf",
  );
  assert.match(parsed.text, /BRD Aplikasi Android/);
  assert.equal(parsed.visuals.length, 1);
  assert.match(parsed.visuals[0].dataUrl, /^data:image\/jpeg;base64,/);
  assert.ok(parsed.visuals[0].dataUrl.length > 2000);
  assert.equal(parsed.pageCount, 1);
});
test("image-only scanned PDF is accepted without a text layer", async () => {
  const canvas = createCanvas(390, 700);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 390, 700);
  ctx.fillStyle = "black";
  ctx.font = "24px sans-serif";
  ctx.fillText("Pesan", 20, 60);
  ctx.strokeRect(10, 10, 370, 680);
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(canvas.toBuffer("image/png"));
  const page = pdf.addPage([390, 700]);
  page.drawImage(image, { x: 0, y: 0, width: 390, height: 700 });
  const parsed = await parseBrdFile(Buffer.from(await pdf.save()), "scan.pdf");
  assert.equal(parsed.text, "");
  assert.equal(parsed.visuals.length, 1);
});
test("Markdown data images and direct wireframes enter the visual pipeline", async () => {
  const canvas = createCanvas(390, 800);
  const png = canvas.toBuffer("image/png");
  const md = await parseBrdFile(
    Buffer.from(
      `# Android\n![Wireframe](data:image/png;base64,${png.toString("base64")})`,
    ),
    "brd.md",
  );
  assert.equal(md.visuals.length, 1);
  assert.doesNotMatch(md.text, /base64/);
  assert.equal((await parseBrdFile(png, "wireframe.png")).visuals.length, 1);
  const remote = await parseBrdFile(
    Buffer.from("![Wireframe](https://example.com/wireframe.png)"),
    "brd.md",
  );
  assert.equal(remote.warnings.length, 1);
});
test("limits reject whole documents explicitly rather than skipping pages", async () => {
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
    parseBrdFile(Buffer.from("data"), "old.doc"),
    /Gunakan PDF/,
  );
});

test("DOCX preserves embedded wireframes along with document text", async () => {
  const { createDocxFixture } = await import("./docx-fixture");
  const parsed = await parseBrdFile(
    await createDocxFixture(),
    "wireframe.docx",
  );
  assert.match(parsed.text, /BRD Aplikasi Android/);
  assert.equal(parsed.visuals.length, 1);
  assert.equal(parsed.visuals[0].width, 390);
  assert.match(parsed.visuals[0].dataUrl, /^data:image\/jpeg;base64,/);
});
