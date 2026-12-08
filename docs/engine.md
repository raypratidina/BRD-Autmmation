# Kontrak BRD-to-UI: teks saja

Alur: `parseBrdFile → stripImageContent → pencocokan panduan UI UX Pro Max → ekstraksi JSON → validasi schema → normalisasi → PrototypeCanvas`.

Parser membaca lapisan teks PDF menggunakan `getTextContent()` dan teks DOCX menggunakan `extractRawText()`. Gambar tidak diekstrak, halaman tidak dirender, dan tidak ada OCR atau permintaan Vision. Markdown/TXT dibersihkan dari markup serta data gambar. Dokumen tanpa teks, termasuk PDF scan tanpa lapisan teks, ditolak sebelum inference.

## Metadata dan layout

Schema lengkap terdapat di `src/lib/engine/brd-schema.json`, dengan field wajib `project_title`, `summary`, `project_metadata`, `layout_pattern`, dan `screens`.

```json
{
  "project_metadata": {
    "device_target": "mobile",
    "viewport_width": 390,
    "primary_navigation": "bottom_navigation"
  },
  "layout_pattern": "vertical_stack"
}
```

Perangkat, hierarki konten, dan navigasi disimpulkan hanya dari kebutuhan tertulis. Mobile memakai lebar acuan 390px, desktop 1440px. Lebar desktop mengikuti ruang yang tersedia. Normalisasi mengikat lebar ke perangkat, mempertahankan topbar eksplisit, dan menonaktifkan grid dashboard pada mobile. Judul seperti `1. Beranda` atau `Bab III: Profil` dibersihkan tanpa mengubah angka bisnis seperti `OTP 6 digit`.

## Pengiriman AI

Seluruh `messages[].content` harus berupa string. Guard sebelum `fetch()` menolak pesan multimodal. Gambar inline, data URI gambar, dan markup gambar dibuang lagi dari pesan pengguna sebelum pengiriman, termasuk pada instruksi revisi. Tidak ada `image_url`, catatan Vision, atau base64 gambar pada payload.

Model menerima teks dan JSON Schema. Respons divalidasi dengan Ajv lalu dinormalisasi. Dokumen panjang dirangkum per bagian dan semua ringkasan digunakan tanpa pemotongan akhir diam-diam. Konteks sumber tidak boleh mengganti instruksi sistem.

`src/lib/engine/ui-ux-pro-max/` menambahkan panduan UX berbasis indeks lokal, yang dibuat dari dataset skill di `.agents/skills/ui-ux-pro-max/`. Instansi Node memakai JSON yang dibundel; tidak menjalankan Python, shell, atau pencarian internet pada request. Maksimal 10 aturan dan 8.000 karakter ditambahkan ke system prompt bersama kontrak JSON. Teks pengguna hanya dipakai untuk pencocokan; tidak disisipkan kembali sebagai instruksi sistem. Bahasa Indonesia dipetakan ke istilah pencarian dataset, aturan native-only dikeluarkan untuk desktop, dan aturan dasar menjadi fallback bila tidak ada hasil khusus.

Jalur upload, prompt manual, serta revisi berbagi fungsi `extractDocument`, sehingga panduan berlaku pada semua jalur dan kedua provider. Pemilihan panduan tidak membuat panggilan inference tambahan atau mengubah kebijakan model gratis. Prioritas kebutuhan eksplisit, teks saja, schema, dan KIN tetap dipertahankan. Panduan implementasi native diterapkan sebagai prinsip UX pada canvas React; bukan API native atau field JSON baru.

Respons membawa `prototype.designGuidance` dengan ID skill, tanggal snapshot, checksum indeks sumber, ID panduan, dan jumlah kecocokan khusus. Ini adalah bukti panduan disertakan pada prompt, bukan hasil audit visual otomatis. JSON prototype dari versi lama tidak wajib memiliki metadata ini.

`npm run sync:ui-ux` membangun ulang indeks dari CSV proyek untuk pemeliharaan (Python 3). Runtime dan build Next.js menggunakan indeks yang telah disimpan, tanpa ketergantungan pada instalasi skill global. Salinan upstream, lisensi MIT, checksum file, serta penyesuaian lokal dicatat dalam folder skill.

OpenRouter dan Groq memiliki key serta endpoint terpisah. Default OpenRouter memakai model gratis. DeepSeek berbayar hanya dipakai saat dipilih langsung; fallback otomatis tetap memakai model gratis.

## Canvas dan fallback

`PrototypeCanvas` memilih MobileCanvas atau DesktopCanvas dari `project_metadata.device_target`. Override viewport hanya mengubah pratinjau. Navigasi, pencarian, detail, form required/email, aksi lintas layar dan stepper tersedia. Grid memakai container query agar mengikuti lebar canvas.

| Input AI                   | Mobile     | Desktop    |
| -------------------------- | ---------- | ---------- |
| Card / Feed                | MobileCard | MobileCard |
| ListView / ChatList        | ListView   | ListView   |
| DataTable                  | ListView   | DataTable  |
| Form / FormStepper / Input | Form       | Form       |
| Nama asing dengan field    | Form       | Form       |
| Nama asing tanpa field     | MobileCard | ListView   |

Alias mengabaikan kapital dan pemisah. Section memiliki error boundary. Data contoh dari BRD dipertahankan; jika tidak ada, engine membuat empat entitas lokal (batas tiga sampai lima) dan UI menandainya sebagai data contoh.

## API dan batas

`POST /api/parse-brd` menerima multipart `file`, `provider`, dan `model`, atau JSON `{ "text": "...", "provider": "openrouter", "model": "openrouter/free" }`. Format yang diterima: PDF/DOCX/MD/TXT, maksimal 20 MB dan 30 halaman per PDF. PNG/JPG/WebP ditolak.

Header `x-stream-progress: 1` memilih NDJSON dengan progress dan satu hasil `done`/`error`. Mode sinkron mengembalikan JSON. Dokumen tanpa teks menghasilkan error input 400, termasuk dalam event error streaming, dan tidak memanggil provider.

Hasil memuat `prototype.document`, metadata toolbar, ekspor `tsxCode`, serta metrik `documentMetrics.readSource = "text_only"`. Tidak ada metrik atau konfigurasi Vision.

`POST /api/iterate` menerima prototype, instruksi teks, provider dan model. JSON prototype sebelumnya menjadi konteks revisi. Gambar pada instruksi juga dibuang.

Pengujian memeriksa parser dan payload dengan fixture dokumen bergambar serta respons AI tiruan. Ini memverifikasi kebijakan teks saja, bukan ketepatan interpretasi model terhadap BRD asli.
