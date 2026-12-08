import type { DocumentCoverage } from "@/lib/engine/document-coverage";

export function DocumentValidationReport({
  report,
}: {
  report: DocumentCoverage;
}) {
  return (
    <details
      open={report.status === "blocked"}
      className="rounded-kin-md border border-border-default p-3 text-xs"
    >
      <summary className="cursor-pointer font-semibold">
        Validasi kebutuhan:{" "}
        {report.status === "passed" ? "Lolos pemeriksaan" : "Belum lengkap"}
      </summary>
      <p className="mt-2 leading-5 text-text-secondary">
        {report.requirements.length} kebutuhan diperiksa dari{" "}
        {report.chunksChecked} bagian teks sumber. Perbaikan otomatis:{" "}
        {report.repairAttempts}. Pemeriksaan AI tetap perlu ditinjau; gambar
        tidak termasuk.
      </p>
      <ul className="mt-2 flex max-h-96 flex-col gap-3 overflow-y-auto">
        {report.requirements.map((item) => (
          <li key={item.id}>
            <p className="font-semibold">
              {item.requirement} ·{" "}
              {item.status === "covered" ? "Terwakili" : "Perlu dilengkapi"}
            </p>
            <blockquote className="mt-1 border-l-2 border-border-default pl-2 text-text-secondary">
              {item.source_quote}
            </blockquote>
            <p className="mt-1 text-text-secondary">
              Layar/komponen: {item.target_ids.join(", ") || "Belum ditemukan"}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
