# Kontrak BRD-to-UI

Alur: `parseBrdFile → analyzeVisuals → extractDocument → validateBrdDocument → normalizeDocument → PrototypeCanvas`.

Parser mempertahankan teks dan gambar. Halaman PDF dirender sebagai gambar untuk menjaga posisi label dan hierarki wireframe. Vision membaca frame UI di dalam halaman, bukan menganggap rasio A4 sebagai rasio aplikasi. Hasil Vision digabung dengan teks BRD sebelum ekstraksi JSON. Dokumen panjang dirangkum per bagian; seluruh ringkasan dimasukkan kembali tanpa pemotongan akhir yang diam-diam.

Extractor memakai `response_format.type = json_schema` dan `strict = true` pada model yang mendukung. JSON Schema lokal digunakan lagi oleh Ajv; respons yang tidak valid mencoba model aktif berikutnya. Input dokumen diperlakukan sebagai data dan tidak boleh mengganti instruksi sistem.

## Kontrak metadata

```json
{
  "project_metadata": {
    "device_target": "mobile",
    "viewport_width": 390,
    "primary_navigation": "bottom_navigation"
  },
  "layout_pattern": "vertical_stack",
  "screens": []
}
```

Cuplikan ini menunjukkan field inti. Schema lengkap juga mewajibkan `project_title` dan `summary`, dengan struktur layar/komponen pada `src/lib/engine/brd-schema.json`. Layar atau section kosong dinormalisasi menjadi daftar berisi data contoh. Nilai desktop memakai lebar acuan 1440 dan navigasi sidebar/topbar. Lebar 1440 adalah referensi desain; canvas desktop mengikuti ruang editor yang tersedia. Mobile memakai lebar maksimal 390px dan mengecil bila ruang tersedia lebih sempit.

Normalisasi mengikat lebar ke target perangkat. `mobile + 1440 + sidebar` menjadi `mobile + 390 + bottom_navigation`. `topbar` eksplisit dipertahankan. `grid_dashboard` tidak dipakai pada mobile. Jika metadata tidak tersedia, petunjuk mobile/Android/ponsel dan desktop/web admin membantu menentukan fallback; alur konsumen ambigu memakai mobile.

## Pemilihan canvas

```tsx
<PrototypeCanvas document={document} />
// Di dalam PrototypeCanvas:
return normalized.project_metadata.device_target === "mobile"
  ? <MobileCanvas document={normalized} />
  : <DesktopCanvas document={normalized} />;
```

Setiap canvas menyimpan layar aktif sendiri. Navigasi, aksi `target_screen_id`, pencarian, detail, form required/email, pesan sukses dan langkah berikutnya dapat diuji. Layout grid memakai container query agar tidak mengikuti lebar jendela editor. Navigasi mobile menyediakan Lainnya ketika layar melebihi lima.

## Mapping dan data

| Input AI | Mobile | Desktop |
| --- | --- | --- |
| `Card`, `ds-card`, `Feed` | MobileCard | MobileCard |
| `ListView`, `ChatList` | ListView | ListView |
| `DataTable`, `ds-data-table` | ListView | DataTable |
| `Form`, `FormStepper`, `Input` | Form | Form |
| Nama tak dikenal dengan field | Form | Form |
| Nama tak dikenal tanpa field | MobileCard | ListView |

Alias mengabaikan kapital, spasi, tanda hubung dan underscore. Lookup hanya memakai properti milik registry. Setiap section memiliki error boundary; kegagalan komponen menampilkan daftar cadangan. Renderer lama juga mendapat kartu data contoh saat nama komponen tidak cocok atau kode gagal.

`ensureMockData` mempertahankan item BRD yang tersedia (termasuk satu atau dua item). Jika tidak tersedia, `generateMockData` membuat empat item secara deterministik, dengan batas tiga sampai lima, nama Indonesia, label status dan format rupiah untuk pesanan/transaksi. UI menandainya sebagai data contoh. Judul dinormalisasi untuk menghapus `1.`, `2.1`, `Bab III`, dan bentuk sejenis tanpa mengubah angka bisnis seperti `OTP 6 digit`.

## API

`POST /api/parse-brd` menerima multipart `file` dan `model`, atau JSON `{ "text": "...", "model": "..." }`. Header `x-stream-progress: 1` memilih NDJSON berisi event progress dan satu hasil `done`/`error`. API sinkron mengembalikan JSON biasa. BRD visual tanpa teks diterima. Visual/base64 tidak dikirim kembali ke klien; hanya metriknya.

Hasil mencakup `prototype.document` sebagai sumber render, `prototype.project_metadata` sebagai ringkasan untuk toolbar, `prototype.tsxCode` sebagai ekspor pemanggil canvas, dan `documentMetrics.visualsAnalyzed` untuk hasil Vision. Kesalahan konfigurasi/schema/provider dibedakan dari kuota 429. Kegagalan Vision tidak dilaporkan sebagai keberhasilan membaca gambar.

`POST /api/iterate` menerima `{ "prototype": ..., "instruction": "...", "model": "..." }` dan mengekstrak dokumen lengkap yang diperbarui. Instruksi eksplisit dapat mengganti perangkat; selain itu metadata sebelumnya tetap menjadi konteks revisi.
