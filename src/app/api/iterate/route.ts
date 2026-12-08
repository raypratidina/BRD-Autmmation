import { AiTimeoutError, runGeneration } from "@/lib/generation-control";
import { NextResponse } from "next/server";
import { getTokenUsage } from "@/lib/token-usage";
import { iterateDynamicPrototype } from "@/lib/codegen-generator";
import { validateGeneratedCode } from "@/lib/guardrails";
import { isAiProvider } from "@/lib/models";
import type { GeneratedPrototype, GenerationProgressEvent } from "@/lib/types";

export const maxDuration = 300;

export async function POST(req: Request) {
  const wantsStream =
    req.headers.get("x-stream-progress") === "1" ||
    (req.headers.get("accept") || "").includes("application/x-ndjson");

  let body: {
    prototype?: GeneratedPrototype;
    instruction?: string;
    model?: string;
    provider?: unknown;
  };

  try {
    body = (await req.json()) as {
      prototype?: GeneratedPrototype;
      instruction?: string;
      model?: string;
      provider?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Body request tidak valid." },
      { status: 400 },
    );
  }

  if (!body.prototype || !body.instruction?.trim()) {
    return NextResponse.json(
      { error: "Prototype dan instruksi revisi wajib diisi." },
      { status: 400 },
    );
  }

  if (body.provider !== undefined && !isAiProvider(body.provider))
    return NextResponse.json(
      { error: "Provider AI tidak didukung." },
      { status: 400 },
    );
  const provider = isAiProvider(body.provider) ? body.provider : undefined;
  const prototype = body.prototype;
  const instruction = body.instruction.trim();
  const model = body.model;

  if (!wantsStream) {
    try {
      const result = await runGeneration(req.signal, () =>
        iterateDynamicPrototype(
          prototype,
          instruction,
          model,
          undefined,
          provider,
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
      return NextResponse.json({ prototype: result.prototype, guardrail });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal menerapkan revisi.";
      return NextResponse.json(
        { error: message, tokenUsage: getTokenUsage(err) },
        { status: err instanceof AiTimeoutError ? 504 : 500 },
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
        sendLine({
          type: "progress",
          event: { ...event, timestamp: Date.now() },
        });
      };

      try {
        emitProgress({
          stage: "parse",
          percent: 12,
          label: "Menerima instruksi revisi PM",
          detail: "Mengunci struktur prototype saat ini untuk diperbarui...",
          status: "done",
        });

        const result = await runGeneration(req.signal, () =>
          iterateDynamicPrototype(
            prototype,
            instruction,
            model,
            emitProgress,
            provider,
            true,
          ),
        );

        if (result.status === "token_limit") {
          emitProgress({
            stage: "generate",
            percent: 100,
            label: "Provider membatasi revisi",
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
          label: "Revisi selesai & siap ditampilkan!",
          detail: `Prototype "${result.prototype.projectTitle}" berhasil diperbarui.`,
          status: "done",
        });

        sendLine({
          type: "done",
          prototype: result.prototype,
          guardrail,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Gagal menerapkan revisi.";
        emitProgress({
          stage: "generate",
          percent: 100,
          label: "Gagal menerapkan revisi",
          detail: message,
          status: "error",
        });
        sendLine({
          type: "error",
          statusCode: err instanceof AiTimeoutError ? 504 : 500,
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
