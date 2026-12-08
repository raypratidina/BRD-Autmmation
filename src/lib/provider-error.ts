import type { AiProvider } from "./models";
import type { TokenLimitEvent, CodegenResult } from "./types";

export type RequestStage =
  "prepare" | "generate" | "validate" | "repair" | "revise";
export class ProviderError extends Error {
  events: TokenLimitEvent[];
  retryAfterSeconds?: number;
  retryable = false;
  requestTooLarge = false;
  constructor(
    public status: number,
    message: string,
    public modelId: string,
    public stage: RequestStage,
    provider: AiProvider,
  ) {
    super(message);
    this.events = [
      { provider, modelId, stage, statusCode: status, reason: message },
    ];
  }
}

export async function providerError(
  response: Response,
  provider: AiProvider,
  model: string,
  stage: RequestStage,
): Promise<ProviderError> {
  const data = await response.json().catch(() => null);
  const raw =
    typeof data?.error?.message === "string" ? data.error.message : "";
  const label = provider === "groq" ? "Groq" : "OpenRouter";
  const header = response.headers.get("retry-after");
  const duration = raw.match(
    /try again in\s+(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)s)?/i,
  );
  const seconds = header
    ? /^\d+(?:\.\d+)?$/.test(header)
      ? Number(header)
      : (Date.parse(header) - Date.now()) / 1000
    : duration
      ? Number(duration[1] || 0) * 3600 +
        Number(duration[2] || 0) * 60 +
        Number(duration[3] || 0)
      : NaN;
  const retry =
    Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
  const metric = /tokens per day|\bTPD\b/i.test(raw)
    ? "token harian"
    : /requests per day|\bRPD\b/i.test(raw)
      ? "permintaan harian"
      : /tokens per minute|\bTPM\b/i.test(raw)
        ? "token per menit"
        : /requests per minute|\bRPM\b/i.test(raw)
          ? "permintaan per menit"
          : "penggunaan API";
  const limit = Number(
    raw.match(/\bLimit\s*:?\s*([\d,]+)/i)?.[1]?.replaceAll(",", ""),
  );
  const used = Number(
    raw.match(/\bUsed\s*:?\s*([\d,]+)/i)?.[1]?.replaceAll(",", ""),
  );
  const requested = Number(
    raw.match(/\bRequested\s*:?\s*([\d,]+)/i)?.[1]?.replaceAll(",", ""),
  );
  const oversized = response.status === 413 || (limit > 0 && requested > limit);
  let message = `${label} gagal (${response.status}). Periksa konfigurasi model dan koneksi API.`;
  if (response.status === 400 && data?.error?.code === "json_validate_failed")
    message = `Struktur JSON dari model ${label} belum sesuai skema (400). Coba model aktif lain atau sederhanakan kebutuhan.`;
  if (response.status === 401 || response.status === 403)
    message = `API key ${label} tidak valid atau tidak memiliki akses (${response.status}). Periksa Pengaturan API.`;
  if (response.status === 402)
    message = `Saldo ${label} tidak mencukupi. Tambahkan kredit pada akun provider.`;
  if (response.status === 429 || response.status === 413) {
    message = oversized
      ? `Permintaan melebihi batas ${metric} ${label} (${response.status}). Bagi dokumen menjadi bagian yang lebih kecil.`
      : `Batas ${metric} ${label} tercapai (${response.status}).`;
    if (limit > 0) message += ` Batas: ${limit.toLocaleString("id-ID")}.`;
    if (Number.isFinite(used))
      message += ` Terpakai: ${used.toLocaleString("id-ID")}.`;
    if (Number.isFinite(requested))
      message += ` Diminta: ${requested.toLocaleString("id-ID")}.`;
    if (!oversized)
      message += retry
        ? ` Coba lagi setelah ${retry} detik.`
        : " Coba lagi setelah kuota pulih; lihat batas akun pada dashboard provider.";
  }
  const error = new ProviderError(
    response.status,
    message,
    model,
    stage,
    provider,
  );
  error.retryAfterSeconds = retry;
  error.requestTooLarge = oversized;
  error.retryable =
    response.status === 429 &&
    !oversized &&
    !metric.includes("harian") &&
    retry !== undefined &&
    retry <= 60;
  return error;
}

export function limitResult(error: ProviderError): CodegenResult {
  return {
    status: "token_limit",
    error: error.message,
    tokenLimit: {
      hit: true,
      events: error.events,
      retryAfterSeconds: error.retryAfterSeconds,
    },
  };
}
