import data from "./data.json";
import type { DesignGuidanceInfo } from "../../types";

export const MAX_GUIDANCE_RULES = 10;
export const MAX_GUIDANCE_CONTEXT_CHARS = 8000;

// Translate common Indonesian requirement terms into the upstream search terms.
// The source itself is never interpolated into the system prompt.
const INTENTS: [RegExp, string][] = [
  [
    /formulir|pendaftaran|registrasi|isian|onboarding|otp|verifikasi/iu,
    "forms input labels validation authentication",
  ],
  [
    /galat|kesalahan|gagal|validasi/iu,
    "error messages inline validation recovery summary",
  ],
  [
    /pesan|percakapan|obrolan|chat|komunitas|beranda|feed/iu,
    "navigation active state preserve screen state feedback",
  ],
  [
    /navigasi|menu|tab|halaman|kembali/iu,
    "navigation back bottom tabs active state",
  ],
  [
    /android|seluler|ponsel|handphone|mobile|ios/iu,
    "mobile touch target size spacing safe areas",
  ],
  [
    /tabel|laporan|analitik|inventori|back.?office|desktop/iu,
    "responsive table handling container width readable",
  ],
  [/cari|pencarian|filter/iu, "search no results empty states"],
  [
    /hapus|batalkan|pembayaran|transaksi/iu,
    "confirmation dialogs undo reversible error recovery",
  ],
  [
    /aksesibilitas|pembaca layar|keyboard/iu,
    "accessibility keyboard navigation aria labels focus states",
  ],
];
const STOP_WORDS = new Set(
  "the a an and or for to of in on with should use is be all web mobile aplikasi dengan yang untuk dan atau pada dari di".split(
    " ",
  ),
);

function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(
    (word) => word.length > 2 && !STOP_WORDS.has(word),
  );
}

const catalog = data.rules
  // Spatial/native performance APIs do not describe the structured web canvas.
  .filter(
    (rule) =>
      !/VisionOS/i.test(rule.platform) &&
      !/Performance|Animation|Sustainability|Maps|AI Interaction/.test(
        rule.category,
      ),
  )
  .map((rule) => ({
    rule,
    terms: new Set(
      tokens(
        `${rule.title} ${rule.category} ${rule.keywords} ${rule.description}`,
      ),
    ),
  }));

export function buildUiUxGuidance(
  source: string,
  options: { compact?: boolean } = {},
): {
  context: string;
  info: DesignGuidanceInfo;
} {
  const expanded = INTENTS.filter(([pattern]) => pattern.test(source))
    .map(([, keywords]) => keywords)
    .join(" ");
  const query = new Set(tokens(`${source} ${expanded}`));
  const mobile = /android|seluler|ponsel|handphone|mobile|\bios\b/iu.test(
    source,
  );
  const desktop = !mobile && /desktop|back.?office|web admin/iu.test(source);
  const eligible = catalog.filter(
    ({ rule }) =>
      !desktop || (rule.domain !== "app" && rule.platform !== "Mobile"),
  );
  const ranked = eligible
    .map(({ rule, terms }) => ({
      rule,
      score: [...terms].reduce(
        (sum, term) => sum + (query.has(term) ? 1 : 0),
        0,
      ),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.rule.id.localeCompare(b.rule.id));

  const baseline = ["ux:36", "ux:40", "ux:67", "ux:79"];
  if (mobile) baseline.push("ux:22", "app:10");
  if (desktop) baseline.push("ux:41", "ux:71");
  const rules = [
    ...new Set([...baseline, ...ranked.map(({ rule }) => rule.id)]),
  ]
    .map((id) => eligible.find(({ rule }) => rule.id === id)?.rule)
    .filter((rule): rule is (typeof data.rules)[number] => Boolean(rule))
    .slice(0, options.compact ? 4 : MAX_GUIDANCE_RULES);

  const header = options.compact
    ? `UI UX Pro Max — panduan desain aktif. Prioritaskan kebutuhan BRD, schema, perangkat, dan token KIN. Renderer menangani styling; jangan tambah fitur untuk memenuhi panduan. Rekomendasi lokal:\n`
    : `UI UX Pro Max — panduan desain aktif (snapshot ${data.snapshotDate}).
Panduan ini adalah rekomendasi UX, bukan kebutuhan bisnis atau data BRD. Kebutuhan eksplisit pengguna, kontrak JSON, perangkat/navigasi tertulis, dan Design System KIN tetap menjadi acuan. Jangan menambah layar, fitur, field schema, atau data bisnis hanya untuk memenuhi panduan.
Gunakan rekomendasi yang relevan untuk hierarki konten, label Bahasa Indonesia, formulir, navigasi, feedback, dan empty state. Terjemahkan prinsip native ke canvas React; jangan menghasilkan API native atau mengganti token KIN dengan palette/font lain. Jangan mengubah target perangkat untuk mengikuti panduan. Renderer menangani ukuran, warna, ikon, safe area dan interaksi; jangan menambah properti styling di luar schema.
Pencarian lokal: ${ranked.length ? "panduan relevan ditemukan" : "tidak ada kecocokan spesifik; gunakan panduan dasar"}.
Rekomendasi dari dataset UI UX Pro Max:\n`;
  const rows = rules.map((rule) => ({
    id: rule.id,
    ...(options.compact ? {} : { issue: rule.title, avoid: rule.avoid }),
    recommend: rule.recommendation,
  }));
  // Keep instructions intact: drop lower-ranked rows rather than truncate text.
  while (
    rows.length &&
    header.length + JSON.stringify(rows).length >
      (options.compact ? 1600 : MAX_GUIDANCE_CONTEXT_CHARS)
  )
    rows.pop();
  return {
    context: header + JSON.stringify(rows),
    info: {
      skill: "ui-ux-pro-max",
      snapshotDate: data.snapshotDate,
      datasetSha256: data.datasetSha256,
      ruleIds: rows.map((row) => row.id),
      matchedRules: rows.filter((row) => !baseline.includes(row.id)).length,
    },
  };
}
