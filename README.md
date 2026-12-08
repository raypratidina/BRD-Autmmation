# BRD-to-UI Converter

Aplikasi Next.js/React/Tailwind yang mengubah **teks BRD** menjadi JSON terstruktur dan UI mobile atau desktop. Mulai versi 8 Desember 2026, dokumen diproses dalam **mode teks saja**. Gambar, wireframe visual, foto, dan diagram tidak dianalisis.

## Menjalankan

Gunakan Node.js **22.13+** (atau 24+). Dari folder proyek:

```sh
npm ci
cp .env.example .env.local
# Isi OPENROUTER_API_KEY atau pasang melalui Pengaturan → API Key.
npm run dev
```

Buka http://localhost:3000. Field pada halaman awal mengikuti urutan:

1. **Provider AI:** pilih Groq atau OpenRouter.
2. **Model AI:** pilih model aktif dari provider tersebut. Kedua field selalu tampil tanpa membuka Pengaturan.
3. **Sumber input:** pilih **Unggah dokumen** (PDF/DOCX/Markdown/TXT) atau **Prompt langsung** untuk menulis kebutuhan tanpa file. Tombol **Gunakan contoh** tersedia pada prompt.

Klik **Buat pratinjau** setelah sumber terisi dan model dipilih. Dokumen dan prompt disimpan terpisah saat berganti sumber; hanya sumber yang sedang dipilih yang dikirim. Mode Otomatis memilih canvas dari metadata perangkat. Pilihan Mobile/Desktop hanya mengubah pratinjau. Revisi membawa JSON sebelumnya sebagai konteks teks.

Panel **Mulai desain** menjadi accordion pada ponsel (lebar layar di bawah 768px), terbuka secara default dan dapat ditutup lewat judulnya. Pada tablet/desktop (768px ke atas), isi panel langsung terlihat tanpa accordion. Menutup accordion tidak menghapus file atau draft prompt; tombol contoh prompt membukanya kembali dan memfokuskan editor. Perubahan ukuran layar tetap mempertahankan input.

Semua bantuan dan konfigurasi tersedia melalui satu tombol **Pengaturan** di kanan atas header: **Cara kerja sistem**, **Panduan lengkap**, **Pengaturan model**, **Pengaturan API**, dan **Daftar design system**. Daftar komponen terbuka dalam dialog. Menu mendukung klik di luar, Escape, serta navigasi keyboard; dialog mengelola fokus dan dapat digulir pada layar kecil.

Area pratinjau awal menampilkan empty state dengan ilustrasi dan tombol **Gunakan contoh prompt**. Tombol ini membuka panel input, memilih prompt langsung, dan mengisi contoh untuk diedit. AI hanya dijalankan setelah pengguna memilih **Buat pratinjau**. Empty state digantikan oleh canvas ketika generasi berhasil.

## Pembacaan dokumen: teks saja

- **PDF:** mengambil lapisan teks dengan PDF.js `getTextContent()`. Halaman tidak dirender menjadi gambar. Tidak ada OCR atau analisis gambar. PDF hasil scan tanpa lapisan teks ditolak dengan pesan yang jelas.
- **DOCX:** memakai Mammoth `extractRawText()`. Gambar tertanam tidak dibuka atau diekstrak.
- **Markdown/TXT:** mengambil teks dan membuang markup gambar, gambar referensi, HTML gambar, SVG, serta data URI gambar sebelum mengirim konteks ke AI. Tautan dokumen biasa dipertahankan.
- **PNG/JPG/JPEG/WebP:** unggahan tidak diterima.
- Maksimal **20 MB per file** dan **30 halaman per PDF**. Dokumen kosong atau tanpa teks ditolak sebelum permintaan AI dibuat.
- Semua permintaan AI berisi pesan teks. Jalur Vision dan pengaturan `*_VISION_MODEL` telah dihapus; variabel lama tidak digunakan.

Panel analisis menampilkan **Mode baca: teks saja**. Metrik menggunakan `documentMetrics.readSource = "text_only"`.

## UI UX Pro Max dalam aplikasi

Skill [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) dibundel di `.agents/skills/ui-ux-pro-max/` bersama instruksi, referensi, skrip, data, lisensi MIT, dan manifest sumber `UPSTREAM.json`. Skill tersedia di proyek, bukan hanya pada instalasi Codex komputer pengembang.

Engine aplikasi memakai indeks lokal **173 panduan UX dan antarmuka aplikasi** dari dataset tersebut. Saat membuat atau merevisi pratinjau, engine mencocokkan kebutuhan teks (termasuk istilah Indonesia), memilih maksimal sepuluh panduan untuk konteks terbatas, lalu menyertakannya pada **system prompt** ekstraksi JSON. Panduan mencakup label, formulir, navigasi, feedback, aksesibilitas, dan layout. Jika tidak ada kecocokan khusus, panduan dasar tetap digunakan dan ditandai sebagai fallback.

Integrasi aktif untuk **Groq maupun OpenRouter**, baik **unggah dokumen maupun prompt langsung**. Pencocokan berjalan lokal tanpa permintaan AI tambahan, tanpa Vision/OCR, dan tanpa Python pada runtime aplikasi. JSON indeks telah dibundel ke kode server. Aplikasi tetap berjalan pada komputer lain setelah diunduh; tidak membaca direktori skill global Codex.

Kebutuhan BRD, target perangkat, JSON Schema, dan token KIN tetap menjadi acuan. Katalog skill lengkap tersedia untuk pekerjaan desain, sementara engine saat ini menggunakan panduan UX/interaksi yang sesuai dengan schema canvas; katalog palette/font tidak mengganti tema KIN. Integrasi mengirim panduan, bukan menjamin kepatuhan visual setiap hasil model.

Halaman awal menampilkan **Panduan desain UI UX Pro Max aktif**. Hasil generasi/revisi menyertakan `prototype.designGuidance` berisi snapshot, checksum dataset, serta ID panduan yang dikirim. Panel hasil menampilkan jumlah panduan tersebut. Prototype lama tanpa metadata ini tetap dapat dibuka dan direvisi.

Untuk pemeliharaan setelah memperbarui dataset vendored, jalankan `npm run sync:ui-ux` (memerlukan Python 3), lalu build kembali. Penggunaan aplikasi normal hanya memerlukan Node.js. Penyesuaian anotasi Python 3.9 pada skrip skill dicatat di `UPSTREAM.json`.

## Struktur engine

- `src/lib/brd-parser.ts`: ekstraksi teks PDF/DOCX/Markdown/TXT.
- `src/lib/engine/text-only.ts`: pembuangan konten gambar dan pesan untuk dokumen tanpa teks.
- `src/lib/engine/brd-schema.json` dan `prompt.ts`: kontrak metadata perangkat, layout, layar, komponen, field, aksi dan contoh data berdasarkan kebutuhan tertulis.
- `src/lib/codegen-generator.ts`: pengiriman teks, validasi JSON Schema, failover model, revisi, dan ekspor TSX.
- `src/components/prototype/PrototypeCanvas.tsx`: memilih MobileCanvas atau DesktopCanvas berdasarkan metadata.
- `MobileCanvas.tsx`: frame maksimal 390px, status bar Android, navigasi bawah/topbar dan menu Lainnya.
- `DesktopCanvas.tsx`: layout responsif dengan sidebar/topbar.
- `component-mapping.ts` dan `normalize.ts`: fallback kartu/daftar/formulir, pembersihan penomoran judul, dan 3–5 data contoh ketika BRD tidak menyediakan data.

Contoh JSON dan BRD tersedia di `examples/`. Kontrak dan alur engine dijelaskan di `docs/engine.md`.

## OpenRouter dan Groq

1. Buat key di https://openrouter.ai/settings/keys atau gunakan key Groq.
2. Buka **Pengaturan → Pengaturan API**, pilih provider, tempel key, lalu **Verifikasi & Pasang**.
3. Pada halaman awal, pilih **Provider AI → Model AI → Sumber input**, isi dokumen atau prompt, lalu klik **Buat pratinjau**.

Default OpenRouter adalah `openrouter/free`. Alternatif gratis: `nvidia/nemotron-3.5-super-vl:free`. DeepSeek V4.1 Flash 1017 tersedia sebagai pilihan berbayar yang harus dipilih langsung; fallback otomatis tidak memakai model berbayar. Semua model digunakan untuk teks saja.

Key diverifikasi melalui endpoint metadata, disimpan pada server lokal, dan tidak dikirim kembali utuh ke frontend. Untuk konfigurasi manual, gunakan `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY=...`, serta `OPENROUTER_MODEL=openrouter/free` di `.env.local`, kemudian restart server. Key yang dipasang lewat aplikasi langsung aktif.

## Design System dan ekspor

UI memakai komponen `src/components/ds` dan token KIN yang tersimpan di repositori. Pencocokan terhadap dua file referensi Figma belum diverifikasi karena konektor gagal membaca node saat implementasi awal.

Ekspor TSX menyertakan JSON dan memanggil PrototypeCanvas. Untuk proyek lain, bawa modul engine, canvas, DS, dan token yang dirujuk. Formulir dan aksi lokal mensimulasikan prototype; penyimpanan data bisnis ke backend tidak termasuk.

## Verifikasi

```sh
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

Pengujian fungsi/integrasi mencakup ekstraksi teks, gambar yang diabaikan, penolakan scan tanpa teks, payload AI hanya teks, JSON/NDJSON, schema, mock data, canvas dan provider. E2E menguji urutan field halaman awal, daftar model berdasarkan provider, pilihan sumber, pengiriman sumber aktif, validasi input kosong/model nonaktif, upload serta interaksi browser dengan respons AI tiruan, tanpa biaya inference. Ketepatan interpretasi AI terhadap BRD pengguna tetap perlu diuji dengan key dan dokumen pengguna.

Hasil pemeriksaan 8 Desember 2026: 28 pengujian fungsi/integrasi, 16 pengujian browser, TypeScript, dan build produksi lulus.
