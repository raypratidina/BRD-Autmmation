import { AiTimeoutError, runGeneration } from "@/lib/generation-control";
import { NextResponse } from "next/server";
import { getTokenUsage } from "@/lib/token-usage";
import { parseBrdFile, BrdInputError, MAX_FILE_BYTES } from "@/lib/brd-parser";
import { generateDynamicPrototype } from "@/lib/codegen-generator";
import { validateGeneratedCode } from "@/lib/guardrails";
import { isAiProvider, type AiProvider } from "@/lib/models";
import { DocumentCoverageError } from "@/lib/engine/document-coverage";
import type { GenerationProgressEvent } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  const wantsStream =
    req.headers.get("x-stream-progress") === "1" ||
    (req.headers.get("accept") || "").includes("application/x-ndjson");

  const contentType = req.headers.get("content-type") || "";
  let fileBuffer: Buffer | null = null;
  let pastedText = "";
  let fileName = "sample-brd.md";
  let model: string | undefined;
  let provider: AiProvider | undefined;

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const providerValue = formData.get("provider");
      if (providerValue !== null && !isAiProvider(providerValue))
        throw new BrdInputError("Provider AI tidak didukung.");
      provider = isAiProvider(providerValue) ? providerValue : undefined;
      const file = formData.get("file") as File | null;
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "File Document wajib diupload." },
          { status: 400 },
        );
      }
      if (file.size > MAX_FILE_BYTES)
        return NextResponse.json(
          { error: "Ukuran file maksimal 20 MB." },
          { status: 400 },
        );
      fileName = file.name;
      const modelVal = formData.get("model");
      model = typeof modelVal === "string" ? modelVal : undefined;
      fileBuffer = Buffer.from(await file.arrayBuffer());
    } else {
      const body = (await req.json()) as {
        text?: string;
        fileName?: string;
        model?: string;
        provider?: unknown;
      };
      pastedText = body.text?.trim() || "";
      fileName = body.fileName || "pasted-document.md";
      model = body.model;
      if (body.provider !== undefined && !isAiProvider(body.provider))
        throw new BrdInputError("Provider AI tidak didukung.");
      provider = isAiProvider(body.provider) ? body.provider : undefined;
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal membaca input Document.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!fileBuffer && !pastedText) {
    return NextResponse.json(
      { error: "Isi Document kosong." },
      { status: 400 },
    );
  }

  if (!wantsStream) {
    try {
      const parsed = await parseBrdFile(
        fileBuffer || Buffer.from(pastedText),
        fileBuffer ? fileName : "pasted.md",
      );
      const { text, pageCount, warnings, parser, parserVersion } = parsed;
      if (!text)
        return NextResponse.json({ error: "Isi BRD kosong." }, { status: 400 });
      const result = await runGeneration(req.signal, () =>
        generateDynamicPrototype(
          text,
          fileName,
          model,
          pageCount,
          undefined,
          warnings,
          provider,
          parser,
          parserVersion,
          Boolean(fileBuffer),
          true,
        ),
      );
      if (result.status === "token_limit") {
        return NextResponse.json(
          { error: result.error, tokenLimit: result.tokenLimit },
          {
            status:
              result.tokenLimit.events.at(-1)?.statusCode === 413 ? 413 : 429,
          },
        );
      }
      const guardrail = validateGeneratedCode(result.prototype.tsxCode);
      return NextResponse.json({
        prototype: result.prototype,
        guardrail,
        extractedPreview: text.slice(0, 600),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal memproses Document.";
      return NextResponse.json(
        {
          error: message,
          tokenUsage: getTokenUsage(err),
          documentValidation:
            err instanceof DocumentCoverageError ? err.report : undefined,
        },
        {
          status:
            err instanceof AiTimeoutError
              ? 504
              : err instanceof DocumentCoverageError
                ? 422
                : err instanceof BrdInputError
                  ? 400
                  : 500,
        },
      );
    }
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const closeSafe = () => {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // already closed
          }
        }
      };

      const sendLine = (payload: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(payload) + "\n"));
        } catch {
          closed = true;
        }
      };

      const emitProgress = (event: GenerationProgressEvent) => {
        if (event.preview) {
          sendLine({
            type: "preview",
            prototype: event.preview,
            guardrail: validateGeneratedCode(event.preview.tsxCode),
          });
        }
        const { preview: _preview, ...statusEvent } = event;
        sendLine({
          type: "progress",
          event: { ...statusEvent, timestamp: Date.now() },
        });
      };

      try {
        emitProgress({
          stage: "parse",
          percent: 10,
          label: fileBuffer
            ? `Membaca file ${fileName}`
            : "Membaca teks Document",
          detail: fileBuffer
            ? "Mengekstrak teks dokumen tanpa membaca gambar..."
            : "Menganalisis teks requirement dari editor...",
          status: "active",
        });

        const { text, pageCount, warnings, parser, parserVersion } =
          await parseBrdFile(
            fileBuffer || Buffer.from(pastedText),
            fileBuffer ? fileName : "pasted.md",
          );
        if (!text) {
          sendLine({
            type: "error",
            statusCode: 400,
            error: "Isi BRD kosong.",
          });
          return;
        }

        emitProgress({
          stage: "parse",
          percent: 20,
          label: "Document berhasil dibaca",
          detail: `${text.length.toLocaleString("id-ID")} karakter • ${pageCount} halaman • ${parser === "docling" ? "Docling" : "parser teks bawaan"} • mode teks saja dari "${fileName}".`,
          status: "done",
        });

        const result = await runGeneration(req.signal, () =>
          generateDynamicPrototype(
            text,
            fileName,
            model,
            pageCount,
            emitProgress,
            warnings,
            provider,
            parser,
            parserVersion,
            Boolean(fileBuffer),
            true,
          ),
        );

        if (result.status === "token_limit") {
          emitProgress({
            stage: "generate",
            percent: 100,
            label: "Provider membatasi permintaan",
            detail: result.error,
            status: "error",
          });
          sendLine({
            type: "error",
            statusCode:
              result.tokenLimit.events.at(-1)?.statusCode === 413 ? 413 : 429,
            error: result.error,
            tokenLimit: result.tokenLimit,
          });
          return;
        }

        const guardrail = validateGeneratedCode(result.prototype.tsxCode);

        emitProgress({
          stage: "render",
          percent: 100,
          label: "Prototype siap ditampilkan!",
          detail: `Berhasil membuat "${result.prototype.projectTitle}" (${result.prototype.modelUsed || "Groq"}).`,
          status: "done",
        });

        sendLine({
          type: "done",
          prototype: result.prototype,
          guardrail,
          extractedPreview: text.slice(0, 600),
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Gagal memproses Document.";
        emitProgress({
          stage: "generate",
          percent: 100,
          label: "Terjadi kesalahan saat memproses Document",
          detail: message,
          status: "error",
        });
        sendLine({
          type: "error",
          statusCode:
            err instanceof AiTimeoutError
              ? 504
              : err instanceof DocumentCoverageError
                ? 422
                : err instanceof BrdInputError
                  ? 400
                  : 500,
          documentValidation:
            err instanceof DocumentCoverageError ? err.report : undefined,
          error: message,
          tokenUsage: getTokenUsage(err),
        });
      } finally {
        closeSafe();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
