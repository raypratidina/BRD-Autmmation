import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";
import { createDocxFixture } from "./docx-fixture";
import { parseBrdFile } from "../src/lib/brd-parser";
import {
  readDoclingText,
  DoclingUnavailableError,
} from "../src/lib/docling-client";

const python =
  process.env.DOCLING_TEST_PYTHON ||
  process.env.DOCLING_PYTHON ||
  path.join(
    homedir(),
    ".codex/runtimes/docling",
    process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
  );
const runtimeAvailable = existsSync(python);
const requiresRuntime = {
  skip: runtimeAvailable ? false : "Install Docling to run real backend checks",
};

async function fixtures() {
  const docx = await createDocxFixture();
  const zip = await JSZip.loadAsync(docx);
  const media = await zip.file("word/media/wireframe.png")!.async("nodebuffer");
  // Content types, rather than just extensions, identify nonstandard media parts.
  zip.file("word/picture.xml", media);
  const types = await zip.file("[Content_Types].xml")!.async("string");
  zip.file(
    "[Content_Types].xml",
    types.replace(
      "</Types>",
      '<Override PartName="/word/picture.xml" ContentType="image/png"/></Types>',
    ),
  );
  const table =
    '<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr><w:tc><w:p><w:r><w:t>Nama layanan</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Status</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Pelaporan</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Aktif</w:t></w:r></w:p></w:tc></w:tr></w:tbl>';
  const xml = await zip.file("word/document.xml")!.async("string");
  zip.file("word/document.xml", xml.replace("</w:body>", table + "</w:body>"));
  const pdf = await PDFDocument.create();
  const page = pdf.addPage();
  page.drawText("BRD Aplikasi Android dengan formulir", { x: 35, y: 800 });
  page.drawImage(await pdf.embedPng(media), {
    x: 100,
    y: 100,
    width: 195,
    height: 350,
  });
  const scan = await PDFDocument.create();
  scan.addPage().drawImage(await scan.embedPng(media), {
    x: 100,
    y: 100,
    width: 195,
    height: 350,
  });
  return {
    "mixed.pdf": Buffer.from(await pdf.save()),
    "mixed.docx": await zip.generateAsync({ type: "nodebuffer" }),
    "scan.pdf": Buffer.from(await scan.save()),
    "empty.docx": await createDocxFixture(false),
  };
}

test(
  "real Docling returns parser provenance and preserves text/table content while ignoring images",
  requiresRuntime,
  async () => {
    const old = {
      python: process.env.DOCLING_PYTHON,
      mode: process.env.BRD_PARSER,
    };
    process.env.DOCLING_PYTHON = python;
    process.env.BRD_PARSER = "docling";
    try {
      const files = await fixtures();
      for (const name of ["mixed.pdf", "mixed.docx"] as const) {
        const result = await parseBrdFile(files[name], name);
        assert.equal(result.parser, "docling");
        assert.equal(result.parserVersion, "2.156.0");
        assert.match(result.text, /BRD Aplikasi Android/);
        assert.doesNotMatch(result.text, /IMAGE_ONLY_SECRET|data:image/);
        if (name.endsWith("docx")) assert.match(result.text, /Pelaporan/);
      }
    } finally {
      restore("DOCLING_PYTHON", old.python);
      restore("BRD_PARSER", old.mode);
    }
  },
);

test(
  "real Docling succeeds with image decoding, PDF rendering, media reads and network disabled",
  requiresRuntime,
  async () => {
    const files = await fixtures();
    const result = spawnSync(python, ["tests/docling-policy.py"], {
      input: JSON.stringify(
        Object.fromEntries(
          Object.entries(files).map(([name, bytes]) => [
            name,
            bytes.toString("base64"),
          ]),
        ),
      ),
      encoding: "utf8",
      timeout: 60000,
      env: {
        NODE_ENV: process.env.NODE_ENV || "test",
        ...Object.fromEntries(
          Object.entries(process.env).filter(
            ([key]) => !key.endsWith("API_KEY"),
          ),
        ),
        PYTHONDONTWRITEBYTECODE: "1",
        HF_HUB_OFFLINE: "1",
        TRANSFORMERS_OFFLINE: "1",
      },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).passed, true);
  },
);

test("missing Docling has an honest auto fallback, a strict error, and does not affect manual text", async () => {
  const old = {
    python: process.env.DOCLING_PYTHON,
    mode: process.env.BRD_PARSER,
  };
  process.env.DOCLING_PYTHON = path.join(
    process.cwd(),
    "missing-docling-python",
  );
  try {
    const pdf = await PDFDocument.create();
    pdf.addPage().drawText("BRD Android");
    process.env.BRD_PARSER = "auto";
    const fallback = await parseBrdFile(
      Buffer.from(await pdf.save()),
      "brd.pdf",
    );
    assert.equal(fallback.parser, "builtin");
    assert.ok(
      fallback.warnings.some((message) =>
        /Docling.*parser teks bawaan/.test(message),
      ),
    );
    process.env.BRD_PARSER = "docling";
    await assert.rejects(
      parseBrdFile(Buffer.from(await pdf.save()), "brd.pdf"),
      DoclingUnavailableError,
    );
    const text = await parseBrdFile(
      Buffer.from("Aplikasi Android"),
      "prompt.md",
    );
    assert.equal(text.parser, "builtin");
    assert.equal(text.text, "Aplikasi Android");
    process.env.BRD_PARSER = "builtin";
    const builtin = await parseBrdFile(
      Buffer.from(await pdf.save()),
      "brd.pdf",
    );
    assert.equal(builtin.parser, "builtin");
    assert.ok(!builtin.warnings.some((message) => /Docling/.test(message)));
  } finally {
    restore("DOCLING_PYTHON", old.python);
    restore("BRD_PARSER", old.mode);
  }
});

test(
  "Docling worker is terminated when the configured timeout expires",
  requiresRuntime,
  async () => {
    const old = {
      python: process.env.DOCLING_PYTHON,
      timeout: process.env.DOCLING_TIMEOUT_MS,
    };
    process.env.DOCLING_PYTHON = python;
    process.env.DOCLING_TIMEOUT_MS = "1";
    try {
      const pdf = await PDFDocument.create();
      pdf.addPage().drawText("BRD Android");
      await assert.rejects(
        readDoclingText(Buffer.from(await pdf.save()), "brd.pdf"),
        /waktu/,
      );
    } finally {
      restore("DOCLING_PYTHON", old.python);
      restore("DOCLING_TIMEOUT_MS", old.timeout);
    }
  },
);

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
