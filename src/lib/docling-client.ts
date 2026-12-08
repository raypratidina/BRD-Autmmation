import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";

export class DoclingUnavailableError extends Error {}
export class DoclingInputError extends Error {}
export interface DoclingTextResult {
  text: string;
  pageCount: number;
  warnings: string[];
  parser: "docling";
  version: string;
  textOnly: true;
  ocr: false;
  images: false;
}

async function doclingPython(): Promise<string> {
  const configured = process.env.DOCLING_PYTHON?.trim();
  const candidate =
    configured ||
    path.join(
      process.cwd(),
      ".venv-docling",
      process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
    );
  try {
    await access(candidate, constants.X_OK);
    return candidate;
  } catch {
    throw new DoclingUnavailableError(
      "Runtime Docling belum tersedia. Jalankan npm run setup:docling atau isi DOCLING_PYTHON.",
    );
  }
}

export async function readDoclingText(
  buffer: Buffer,
  fileName: string,
): Promise<DoclingTextResult> {
  const python = await doclingPython();
  const worker = path.join(
    process.cwd(),
    ".agents/skills/docling/scripts/convert_text.py",
  );
  const configuredTimeout = Number(process.env.DOCLING_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(configuredTimeout) && configuredTimeout > 0
      ? Math.min(configuredTimeout, 120000)
      : 60000;
  return new Promise((resolve, reject) => {
    const child = spawn(python, [worker, "--name", path.basename(fileName)], {
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      // The parser has no need for AI keys or provider credentials.
      env: {
        NODE_ENV: process.env.NODE_ENV || "production",
        ...Object.fromEntries(
          Object.entries({
            PATH: process.env.PATH,
            HOME: process.env.HOME,
            SYSTEMROOT: process.env.SYSTEMROOT,
            TMPDIR: process.env.TMPDIR,
            TEMP: process.env.TEMP,
            PYTHONUTF8: "1",
            PYTHONIOENCODING: "utf-8",
            PYTHONDONTWRITEBYTECODE: "1",
            HF_HUB_OFFLINE: "1",
            TRANSFORMERS_OFFLINE: "1",
          }).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        ),
      },
    });
    const chunks: Buffer[] = [];
    let bytes = 0;
    let oversized = false;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > 8 * 1024 * 1024) {
        oversized = true;
        child.kill("SIGKILL");
      } else chunks.push(chunk);
    });
    child.stderr.resume();
    child.stdin.on("error", () => {}); // A dependency failure may close stdin early.
    child.on("error", () => {
      clearTimeout(timer);
      reject(
        new DoclingUnavailableError("Runtime Docling tidak dapat dijalankan."),
      );
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut)
        return reject(
          new DoclingUnavailableError(
            "Batas waktu pembacaan Docling tercapai.",
          ),
        );
      if (oversized)
        return reject(
          new DoclingInputError("Hasil teks Docling melebihi batas ekstraksi."),
        );
      let result;
      try {
        result = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        return reject(
          new DoclingUnavailableError(
            "Runtime Docling tidak mengembalikan hasil yang valid.",
          ),
        );
      }
      if (result.code === "unavailable" || code === 3)
        return reject(
          new DoclingUnavailableError(
            "Dependensi Docling belum lengkap. Jalankan setup Docling.",
          ),
        );
      if (code !== 0 || result.error)
        return reject(
          new DoclingInputError(
            typeof result.error === "string"
              ? result.error
              : "Dokumen tidak dapat dibaca oleh Docling.",
          ),
        );
      if (
        result.parser !== "docling" ||
        result.textOnly !== true ||
        result.ocr !== false ||
        result.images !== false ||
        typeof result.text !== "string" ||
        !Number.isSafeInteger(result.pageCount) ||
        result.pageCount < 1 ||
        typeof result.version !== "string"
      )
        return reject(
          new DoclingUnavailableError(
            "Hasil Docling tidak memenuhi kontrak teks saja.",
          ),
        );
      resolve({
        ...result,
        warnings: Array.isArray(result.warnings)
          ? result.warnings.filter((w: unknown) => typeof w === "string")
          : [],
      });
    });
    child.stdin.end(buffer);
  });
}
