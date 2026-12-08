import { cacheKey } from "./generation-cache";
import { ProviderError, type RequestStage } from "./provider-error";
import type { AiProvider } from "./models";
import { checkGeneration } from "./generation-control";

const positive = (value: string | undefined, fallback: number) =>
  Number.isFinite(Number(value)) && Number(value) >= 1000
    ? Number(value)
    : fallback;
export const groqMinuteBudget = () =>
  positive(process.env.GROQ_TPM_BUDGET, 8000);
export const groqRequestBudget = () =>
  Math.floor(
    Math.min(
      positive(process.env.GROQ_REQUEST_TOKEN_BUDGET, 6000),
      groqMinuteBudget() * 0.8,
    ),
  );
// Conservative estimate, not a tokenizer or a guarantee of provider accounting.
export const estimateInputTokens = (body: Record<string, unknown>) =>
  Math.ceil(
    Buffer.byteLength(
      JSON.stringify({
        messages: body.messages,
        response_format: body.response_format,
      }),
      "utf8",
    ) / 3,
  ) + 128;

export function budgetRequest(
  body: Record<string, unknown>,
  provider: AiProvider,
  stage: RequestStage,
) {
  const request = { ...body };
  if (provider !== "groq") return { body: request, reserved: 0 };
  const input = estimateInputTokens(request);
  const available = groqRequestBudget() - input;
  if (available < 768) {
    const error = new ProviderError(
      413,
      "Konteks permintaan terlalu besar untuk anggaran Groq. Sistem perlu membagi bagian sumber atau konteks rancangan.",
      String(body.model),
      stage,
      provider,
    );
    error.requestTooLarge = true;
    throw error;
  }
  request.max_completion_tokens = Math.min(
    Number(body.max_completion_tokens) || 3072,
    3072,
    available,
  );
  return {
    body: request,
    reserved: input + Number(request.max_completion_tokens),
  };
}

type Reservation = { at: number; tokens: number };
export class MinuteGate {
  private records: Reservation[] = [];
  private tail = Promise.resolve();
  private pending = 0;
  get idle() {
    return this.pending === 0;
  }
  constructor(
    private capacity: number,
    private now = () => Date.now(),
    private sleep = (ms: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, ms)),
  ) {}
  async reserve(
    tokens: number,
    onWait: (seconds: number) => void = () => {},
    signal?: AbortSignal,
  ) {
    if (!Number.isFinite(tokens) || tokens <= 0 || tokens > this.capacity)
      throw new Error("Reservasi token melebihi anggaran per menit.");
    this.pending++;
    const previous = this.tail;
    let unlock!: () => void;
    this.tail = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    await previous;
    try {
      let announcedUntil = 0;
      for (;;) {
        signal?.throwIfAborted();
        this.records = this.records.filter((r) => r.at + 60000 > this.now());
        if (
          !this.records.length ||
          this.records.reduce((n, r) => n + r.tokens, 0) + tokens <=
            this.capacity
        )
          break;
        // Find the expiry that releases enough capacity, not just the oldest one.
        let used = this.records.reduce((n, r) => n + r.tokens, 0);
        let until = this.now();
        for (const record of this.records) {
          used -= record.tokens;
          until = record.at + 60000;
          if (used + tokens <= this.capacity) break;
        }
        const wait = Math.max(1, until - this.now());
        if (announcedUntil !== until) {
          onWait(Math.ceil(wait / 1000));
          announcedUntil = until;
        }
        await this.sleep(Math.min(wait, 1000));
      }
      const record = { at: this.now(), tokens };
      this.records.push(record);
      return (actual?: number) => {
        if (Number.isFinite(actual) && actual! >= 0) record.tokens = actual!;
      };
    } finally {
      this.pending--;
      unlock();
    }
  }
}
const gates = new Map<string, { gate: MinuteGate; at: number }>();
export async function reserveGroq(
  key: string,
  model: string,
  tokens: number,
  onWait: (seconds: number) => void,
  signal?: AbortSignal,
) {
  checkGeneration();
  if (process.env.BRD_RATE_LIMIT_PACING === "off")
    return (_actual?: number) => {};
  const id = cacheKey(key, model, groqMinuteBudget());
  for (const [k, v] of gates)
    if (v.at + 120000 < Date.now() && v.gate.idle) gates.delete(k);
  let item = gates.get(id);
  if (!item) {
    item = {
      gate: new MinuteGate(Math.floor(groqMinuteBudget() * 0.9)),
      at: Date.now(),
    };
    gates.set(id, item);
  }
  item.at = Date.now();
  return item.gate.reserve(tokens, onWait, signal);
}
