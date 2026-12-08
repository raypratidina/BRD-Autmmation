import type { DocumentCoverage } from "./engine/document-coverage";
import type {
  GeneratedPrototype,
  GenerationProgressEvent,
  GuardrailReport,
  TokenLimitInfo,
  TokenUsageInfo,
} from "./types";

export type GenerationResponse =
  | {
      type: "done";
      prototype: GeneratedPrototype;
      guardrail: GuardrailReport;
      extractedPreview?: string;
    }
  | {
      type: "error";
      error: string;
      statusCode?: number;
      tokenLimit?: TokenLimitInfo;
      documentValidation?: DocumentCoverage;
      tokenUsage?: TokenUsageInfo;
    };
type StreamEvent =
  | GenerationResponse
  | {
      type: "preview";
      prototype: GeneratedPrototype;
      guardrail: GuardrailReport;
    }
  | { type: "progress"; event: GenerationProgressEvent };

export class GenerationCancelledError extends Error {
  constructor() {
    super("Proses dihentikan. Hasil yang sudah terbentuk tetap dipertahankan.");
  }
}
export class GenerationIdleError extends Error {
  constructor() {
    super(
      "Batas waktu menunggu pembaruan dari server terlewati. Proses dihentikan. Hasil yang sudah terbentuk tetap dipertahankan; periksa koneksi sebelum mencoba lagi.",
    );
  }
}
export function generationErrorMessage(error: unknown): string {
  const message =
    error instanceof Error ? error.message : "Gagal memproses permintaan.";
  return /timeout|timed out|aborted due to timeout/i.test(message)
    ? "Waktu tunggu respons AI habis. Proses dihentikan. Hasil yang sudah terbentuk tetap dipertahankan; coba lagi atau gunakan lingkup BRD yang lebih kecil."
    : message;
}

// Idle timeout, not a limit on the whole document. Explicit quota waits get grace.
export async function requestGeneration(
  url: string,
  init: RequestInit,
  onEvent: (event: StreamEvent) => void,
  { signal, idleMs = 90000 }: { signal?: AbortSignal; idleMs?: number } = {},
): Promise<GenerationResponse> {
  const controller = new AbortController();
  const parent = signal ?? init.signal ?? undefined;
  const onParent = () =>
    controller.abort(parent?.reason ?? new GenerationCancelledError());
  parent?.addEventListener("abort", onParent, { once: true });
  if (parent?.aborted) onParent();
  let timer: ReturnType<typeof setTimeout>;
  let rejectAbort!: () => void;
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = () => reject(controller.signal.reason);
    controller.signal.addEventListener("abort", rejectAbort, { once: true });
  });
  const arm = (event?: StreamEvent) => {
    clearTimeout(timer);
    const until =
      event?.type === "progress" ? event.event.wait?.until : undefined;
    const quotaGrace = Number.isFinite(until)
      ? Math.min(120000, Math.max(0, until! - Date.now())) + 30000
      : 0;
    timer = setTimeout(
      () => controller.abort(new GenerationIdleError()),
      Math.max(idleMs, quotaGrace),
    );
  };
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    controller.signal.throwIfAborted();
    arm();
    const response = await Promise.race([
      fetch(url, { ...init, signal: controller.signal }),
      aborted,
    ]);
    if (
      !response.headers.get("content-type")?.includes("application/x-ndjson") ||
      !response.body
    ) {
      const data = await Promise.race([response.json(), aborted]);
      return {
        ...data,
        type: response.ok ? "done" : "error",
        ...(response.ok ? {} : { statusCode: response.status }),
      };
    }
    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const consume = (line: string): GenerationResponse | undefined => {
      let event: StreamEvent;
      try {
        event = JSON.parse(line);
      } catch {
        return;
      }
      if (
        !event ||
        !["progress", "preview", "done", "error"].includes(event.type)
      )
        return;
      if (
        event.type === "progress" &&
        (!event.event ||
          !Number.isFinite(event.event.percent) ||
          typeof event.event.label !== "string")
      )
        return;
      if (
        (event.type === "preview" || event.type === "done") &&
        (!event.prototype || !event.guardrail)
      )
        return;
      if (event.type === "error" && typeof event.error !== "string") return;
      arm(event);
      onEvent(event);
      if (event.type === "done" || event.type === "error") return event;
    };
    for (;;) {
      const { value, done } = await Promise.race([reader.read(), aborted]);
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const terminal = consume(line);
        if (terminal) return terminal;
      }
      if (done) {
        const terminal = consume(buffer);
        if (terminal) return terminal;
        throw new Error(
          "Koneksi berakhir sebelum hasil akhir diterima. Hasil yang sudah terbentuk tetap dipertahankan; coba lagi.",
        );
      }
    }
  } finally {
    clearTimeout(timer!);
    parent?.removeEventListener("abort", onParent);
    controller.signal.removeEventListener("abort", rejectAbort);
    if (reader) {
      void reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    controller.abort();
  }
}
