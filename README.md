# BRD-to-UI Converter

Engine Next.js/React/Tailwind yang mengubah BRD menjadi JSON terstruktur dan merender UI sesuai target perangkat. AI menentukan kebutuhan layar; komponen React lokal menentukan rendering. Tidak ada template dashboard wajib.

## Menjalankan

Gunakan Node.js **22.13+** (atau 24+).

```sh
npm ci
cp .env.example .env.local
# Isi OPENROUTER_API_KEY di .env.local atau melalui Pengaturan → API Key.
npm run dev
```

Buka http://localhost:3000. Unggah BRD atau gunakan teks contoh, lalu pilih **Buat pratinjau**. Mode **Otomatis** mengikuti metadata BRD. Tombol Mobile/Desktop hanya mengubah pratinjau, tanpa menimpa metadata proyek. Revisi menggunakan JSON sebelumnya agar perangkat dan kebutuhan yang tidak direvisi tetap masuk konteks.

## Deliverable engine

- `src/lib/engine/brd-schema.json`: JSON Schema output wajib (`project_metadata`, `layout_pattern`, `screens`) serta struktur komponen, field, aksi, dan data contoh.
- `src/lib/engine/prompt.ts`: system prompt extractor, prioritas bukti platform/wireframe, pola UI Indonesia, aturan tanpa penomoran judul.
- `src/components/prototype/MobileCanvas.tsx`: frame ponsel 390px, sudut membulat, status bar Android, navigasi bawah atau topbar sesuai metadata; menu Lainnya untuk lebih dari lima layar.
- `src/components/prototype/DesktopCanvas.tsx`: lebar penuh responsif, sidebar atau topbar sesuai metadata.
- `src/components/prototype/PrototypeCanvas.tsx`: pemilihan canvas otomatis, normalisasi defensif dan override viewport sementara.
- `src/components/prototype/component-mapping.ts`: normalisasi alias, fallback MobileCard/ListView, tabel menjadi daftar pada mobile, field formulir dipertahankan.
- `src/lib/engine/normalize.ts`: normalisasi metadata, penghilangan penomoran judul, layar cadangan dan data tiruan 3–5 entitas. Contoh data BRD tidak ditambah atau ditimpa.
- `src/lib/brd-parser.ts`: teks dan visual PDF/DOCX/Markdown serta wireframe gambar.
- `src/lib/codegen-generator.ts`: Vision terpisah, ekstraksi JSON tervalidasi, failover model dan ekspor TSX deterministik.

Contoh JSON lengkap tersedia di `examples/mobile.json` dan `examples/desktop.json`. Contoh BRD untuk uji manual tersedia di folder yang sama. Dokumen arsitektur dan contoh pemanggilan ada di `docs/engine.md`.

## Format dan batas pembacaan

- PDF: seluruh halaman dirender, sehingga gambar scan, wireframe raster, dan bentuk vektor ikut dianalisis. Maksimal 30 halaman dan 20 MB per file; dokumen yang melebihi batas ditolak dengan pesan jelas.
- DOCX: teks dan gambar tertanam diteruskan ke pipeline. Maksimal 30 gambar dan 20 MB. Gambar eksternal/format yang tidak dapat dibaca menghasilkan catatan atau kegagalan pembacaan.
- Markdown/TXT: teks; Markdown mendukung gambar base64. Gambar URL/HTML diberi catatan dan perlu dilampirkan sebagai PDF/DOCX/gambar agar terbaca. Server tidak mengunduh URL arbitrer.
- PNG/JPG/WebP: wireframe tanpa teks juga diterima.
- `GROQ_VISION_MODEL` default `qwen/qwen3.8-27b`; maksimal tiga gambar setiap permintaan. Semua batch harus berhasil sebelum jumlah visual dinyatakan telah dianalisis. Model Vision harus aktif.
- PDF/DOCX memerlukan Node runtime dengan native dependency `@napi-rs/canvas`; bukan Edge runtime.

## Design System

Implementasi menggunakan komponen `src/components/ds` serta token KIN yang sudah tersedia di repositori. Konektor Figma gagal membaca kedua node referensi yang diberikan saat pekerjaan ini dilakukan. Karena itu, kesesuaian visual/token terhadap versi dua file Figma tersebut **belum diverifikasi**. Tidak ada aset Figma sementara yang ditambahkan.

## Verifikasi

```sh
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

Unit/integration test memakai respons AI tiruan: memeriksa kontrak schema, metadata, alias, fallback, pelestarian data, rendering React, parser PDF vektor/scan/DOCX, batch Vision, JSON/NDJSON API, revisi dan kegagalan provider. E2E memakai fixture respons API untuk menguji canvas dan interaksi browser tanpa biaya AI. Pengujian dengan Groq sungguhan memerlukan API key pengguna.

Ekspor TSX menggunakan `PrototypeCanvas` dan menyertakan JSON dokumen; untuk digunakan di proyek lain, salin modul engine/canvas/DS dan token yang dirujuk, atau bawa seluruh repositori. Formulir dan aksi lokal mensimulasikan alur prototype; penyimpanan bisnis ke backend bukan bagian engine ini.

## Hasil pemeriksaan pada 7 Desember 2026

- 22 pengujian fungsi/integrasi: lulus.
- 7 pengujian browser pada build produksi: lulus.
- TypeScript, build produksi Next.js, dan pemeriksaan whitespace Git: lulus.
- Parser PDF vektor, PDF scan, DOCX bergambar, Markdown base64 dan wireframe gambar: teruji.
- Panggilan Groq/OpenRouter dengan key pengguna dan pencocokan visual kedua file Figma: belum diverifikasi; lihat batasan di atas.

## Menghubungkan OpenRouter

1. Buat API key di https://openrouter.ai/settings/keys.
2. Buka **Pengaturan → API Key** pada aplikasi.
3. Pilih **Provider AI: OpenRouter**, tempel key, lalu **Verifikasi & Pasang**.
4. Pilih model OpenRouter pada panel input dan klik **Buat pratinjau**.

Verifikasi menggunakan endpoint metadata key tanpa membuat completion. Key disimpan pada server lokal; frontend menerima status dan versi tersamarkan. Provider dan key yang dipilih dipakai untuk teks, Vision, serta revisi. Failover tetap di provider yang sama. Pilihan utama adalah `openrouter/free` (router gratis otomatis) dengan alternatif `nvidia/nemotron-3.5-super-vl:free`. Keduanya mendukung input gambar dan keluaran terstruktur menurut katalog OpenRouter saat diperiksa. DeepSeek V4.1 Flash 1017 tersedia sebagai pilihan berbayar yang harus dipilih langsung. Fallback otomatis OpenRouter tetap hanya memakai model gratis. Jika saldo tidak cukup, aplikasi memberi pesan kredit OpenRouter.

Konfigurasi alternatif melalui `.env.local`: `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY=...`, dan `OPENROUTER_MODEL=openrouter/free`. Restart server bila mengubah file konfigurasi secara manual. API key yang disimpan lewat aplikasi aktif langsung.

Dokumentasi: https://openrouter.ai/docs/guides/features/structured-outputs dan https://openrouter.ai/docs/api-reference/limits.

Model gratis mengikuti batas permintaan dan ketersediaan OpenRouter. Model Vision berbayar hanya dapat dipakai jika model tersebut juga dipilih langsung untuk proses tersebut.

Model tambahan: `deepseek/deepseek-v4.1-flash-1017` mendukung teks, gambar, dan JSON Schema. Model ini berbayar, diberi label pada dropdown, dan tidak dimasukkan sebagai fallback otomatis. Default tetap `openrouter/free`.
