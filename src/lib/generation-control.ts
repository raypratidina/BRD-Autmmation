import { AsyncLocalStorage } from "node:async_hooks";
import type { AiProvider } from "./models";
import type { RequestStage } from "./provider-error";

const signals = new AsyncLocalStorage<AbortSignal>();
export const generationSignal = () => signals.getStore();
export const runGeneration = <T>(signal: AbortSignal, work: () => T): T =>
  signals.run(signal, work);
export const checkGeneration = () => generationSignal()?.throwIfAborted();

export class AiTimeoutError extends Error {
  readonly status = 504;
  constructor(
    provider: AiProvider,
    public stage: RequestStage,
    milliseconds: number,
  ) {
    super(
      `Respons ${provider === "groq" ? "Groq" : "OpenRouter"} melewati batas waktu ${Math.ceil(milliseconds / 1000)} detik. Proses dihentikan tanpa mencoba model lain otomatis. Coba lagi atau gunakan lingkup BRD yang lebih kecil.`,
    );
    this.name = "AiTimeoutError";
  }
}

// Bound both response headers and the entire body; abort the upstream request.
export async function providerDeadline<T>(
  work: (signal: AbortSignal) => Promise<T>,
  provider: AiProvider,
  stage: RequestStage,
  milliseconds = 60000,
): Promise<T> {
  const parent = generationSignal();
  parent?.throwIfAborted();
  const controller = new AbortController();
  const onParent = () => controller.abort(parent!.reason);
  parent?.addEventListener("abort", onParent, { once: true });
  const timer = setTimeout(
    () => controller.abort(new AiTimeoutError(provider, stage, milliseconds)),
    milliseconds,
  );
  let onAbort!: () => void;
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(controller.signal.reason);
    controller.signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([work(controller.signal), aborted]);
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    // Normalize timeout errors raised directly by transports as well.
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" ||
        /aborted due to timeout/i.test(error.message))
    )
      throw new AiTimeoutError(provider, stage, milliseconds);
    throw error;
  } finally {
    clearTimeout(timer);
    parent?.removeEventListener("abort", onParent);
    controller.signal.removeEventListener("abort", onAbort);
  }
}
