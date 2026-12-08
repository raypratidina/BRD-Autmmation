import type { TokenUsageInfo } from "@/lib/types";
const labels = {
  prepare: "Persiapan",
  generate: "Rancangan",
  validate: "Validasi",
  repair: "Perbaikan",
  revise: "Revisi",
};
export function TokenUsageReport({ usage }: { usage: TokenUsageInfo }) {
  return (
    <details className="rounded-kin-md border border-border-default p-3 text-xs">
      <summary className="cursor-pointer font-semibold">
        Token dilaporkan: {usage.totalTokens.toLocaleString("id-ID")} ·{" "}
        {usage.requests} permintaan
      </summary>
      <p className="mt-2 leading-5 text-text-secondary">
        Input {usage.inputTokens.toLocaleString("id-ID")} · Output{" "}
        {usage.outputTokens.toLocaleString("id-ID")} · Cache {usage.cacheHits}.
        Reasoning dilaporkan {usage.reasoningTokens.toLocaleString("id-ID")}{" "}
        sudah termasuk output.
      </p>
      {usage.unreportedRequests > 0 && (
        <p className="mt-2 text-text-secondary">
          {usage.unreportedRequests} permintaan belum melaporkan pemakaian
          token; total ini belum lengkap.
        </p>
      )}
      <ul className="mt-2 space-y-1 text-text-secondary">
        {usage.stages.map((r) => (
          <li key={r.stage}>
            {labels[r.stage]}: {r.inputTokens + r.outputTokens} token ·{" "}
            {r.requests} permintaan · {r.cacheHits} cache
          </li>
        ))}
      </ul>
      <p className="mt-2 text-text-secondary">
        Pemakaian percobaan ini berdasarkan respons provider. Cache lokal
        berlaku sementara; batas akun mengikuti provider.
      </p>
    </details>
  );
}
