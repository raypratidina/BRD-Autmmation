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

Buka http://localhost:3000. Default provider adalah **Groq** dengan model **GPT-OSS 120B (`openai/gpt-oss-120b`)**, tersedia pada kuota gratis Groq. Key tetap dipasang melalui Pengaturan API. Provider/model lain dapat dipilih manual. Field pada halaman awal mengikuti urutan:

1. **Provider AI:** pilih Groq atau OpenRouter.
2. **Model AI:** pilih model aktif dari provider tersebut. Kedua field selalu tampil tanpa membuka Pengaturan.
3. **Sumber input:** pilih **Unggah dokumen** (PDF/DOCX/Markdown/TXT) atau **Prompt langsung** untuk menulis kebutuhan tanpa file. Tombol **Gunakan contoh** tersedia pada prompt.

Klik **Buat pratinjau** setelah sumber terisi dan model dipilih. Dokumen dan prompt disimpan terpisah saat berganti sumber; hanya sumber yang sedang dipilih yang dikirim. Mode Otomatis memilih canvas dari metadata perangkat. Pilihan Mobile/Desktop hanya mengubah pratinjau. Revisi membawa JSON sebelumnya sebagai konteks teks.

Tampilan awal memakai card Mulai desain di kiri dan empty state di kanan tanpa accordion. Selama pratinjau mobile, panel tetap terlihat di samping. Setelah pratinjau memakai target desktop (otomatis atau pilihan Desktop), panel berubah menjadi accordion horizontal di atas proses. Menutupnya mempertahankan file, draft, dan pilihan model. Beralih ke Mobile mengembalikan panel biasa; setiap masuk ke mode Desktop, panel dimulai tertutup. Panel yang dibuka manual tetap terbuka selama pembaruan hasil pada mode yang sama.

Semua bantuan dan konfigurasi tersedia melalui satu tombol **Pengaturan** di kanan atas header: **Cara kerja sistem**, **Panduan lengkap**, **Pengaturan model**, **Pengaturan API**, dan **Daftar design system**. Daftar komponen terbuka dalam dialog. Menu mendukung klik di luar, Escape, serta navigasi keyboard; dialog mengelola fokus dan dapat digulir pada layar kecil.

Area pratinjau awal menampilkan empty state dengan ilustrasi dan tombol **Gunakan contoh prompt**. Tombol ini membuka panel input, memilih prompt langsung, dan mengisi contoh untuk diedit. AI hanya dijalankan setelah pengguna memilih **Buat pratinjau**. Empty state digantikan oleh canvas ketika generasi berhasil.

## Pembacaan dokumen: teks saja

- **PDF:** Docling mengambil lapisan teks melalui backend PDFium `get_text_cells()`. Parser cadangan memakai PDF.js `getTextContent()`. Halaman tidak dirender menjadi gambar. Tidak ada OCR atau analisis gambar. PDF hasil scan tanpa lapisan teks ditolak dengan pesan yang jelas.
- **DOCX:** Docling membaca teks, judul, daftar, dan tabel setelah elemen visual/media dihapus dari paket DOCX dalam memori. Media tidak dibuka atau didekompresi. Parser cadangan memakai Mammoth `extractRawText()`.
- **Markdown/TXT:** mengambil teks dan membuang markup gambar, gambar referensi, HTML gambar, SVG, serta data URI gambar sebelum mengirim konteks ke AI. Tautan dokumen biasa dipertahankan.
- **PNG/JPG/JPEG/WebP:** unggahan tidak diterima.
- Maksimal **20 MB per file** dan **30 halaman per PDF**. Dokumen kosong atau tanpa teks ditolak sebelum permintaan AI dibuat.
- Semua permintaan AI berisi pesan teks. Jalur Vision dan pengaturan `*_VISION_MODEL` telah dihapus; variabel lama tidak digunakan.

Panel analisis menampilkan **Mode baca: teks saja**. Metrik menggunakan `documentMetrics.readSource = "text_only"`.

## Docling di Codex dan BRD-to-UI

[Docling](https://github.com/docling-project/docling) adalah pustaka pemrosesan dokumen Python. Proyek ini menyediakan **skill adapter lokal** `.agents/skills/docling/`, bukan skill penggunaan resmi dari upstream. Adapter yang sama dapat dipasang pada `~/.codex/skills/docling` untuk Codex.

Integrasi memakai **Docling Slim 2.156.0**, Docling Core 2.110.0, dan backend PDF/DOCX dalam lingkungan Python terisolasi. Pipeline OCR, VLM, pengenalan layout visual, dan model unduhan tidak dijalankan. Pemrosesan hanya mengambil teks dan struktur teks. Gambar tertanam, file gambar mandiri, serta dokumen scan tanpa teks tidak diproses.

Untuk komputer baru atau hasil unduh ZIP, siapkan Python **3.12+**, lalu:

```sh
npm run setup:docling -- --python /path/to/python3.12
npm run check:docling
```

Setup membuat `.venv-docling` di proyek; lingkungan dan paket Python tidak disertakan dalam ZIP/GitHub. Jika runtime berada di tempat lain, isi `DOCLING_PYTHON=/path/to/environment/bin/python` pada `.env.local` (Windows: `Scripts/python.exe`) dan restart server. Key Groq/OpenRouter tidak perlu diubah.

`BRD_PARSER=auto` memilih Docling bila tersedia. Jika runtime tidak tersedia, fallback ke parser teks bawaan diberi catatan dan nama parser yang sebenarnya. `BRD_PARSER=docling` mewajibkan Docling; `BRD_PARSER=builtin` memilih parser Node. Kesalahan dokumen/scan tanpa teks tidak disamarkan sebagai fallback. Markdown/TXT dan prompt manual tetap memakai sanitizer Node sehingga tidak memerlukan proses Python.

Hasil menyertakan `documentMetrics.parser` (`docling` / `builtin`) dan `parserVersion`. Panel analisis menampilkan pembaca dokumen yang benar-benar digunakan. Bridge mengirim byte melalui stdin tanpa shell atau file temporer, membatasi waktu/output, dan tidak meneruskan API key AI ke Python. Worker disertakan dalam tracing build Next.js.

Skill Codex dapat diperiksa dengan `python3 /path/to/docling/scripts/run.py --check` dan digunakan dengan `--input /path/to/file.pdf`. Launcher mencari runtime yang dikonfigurasi, `.venv-docling` pada proyek aktif, atau runtime bersama Codex. Konfigurasi dan kontrak ada pada referensi skill.

## Validasi kebutuhan sebelum pratinjau

Setiap unggahan PDF/DOCX/MD/TXT melewati pemeriksaan sebelum canvas ditampilkan. Docling menjadi sumber teks untuk PDF/DOCX; Markdown/TXT tetap memakai parser teks bawaan. **Docling mengekstrak teks, sedangkan model AI yang dipilih memeriksa kelengkapan rancangan.**

Validator membandingkan rancangan JSON dengan teks sumber asli setelah pembersihan konten gambar, bukan hanya ringkasan. Aspek yang diperiksa: perangkat, navigasi, layar, field, aksi, validasi, data, peran, dan aturan bisnis. Setiap kebutuhan yang teridentifikasi membawa kutipan persis dari sumber dan ID layar/komponen. Kutipan yang tidak ada atau ID bukti yang tidak sah tidak dapat meloloskan hasil.

Jika audit awal menemukan kebutuhan `partial`/`missing`, engine mengirim maksimal satu permintaan perbaikan AI. Respons perbaikan yang lolos validasi JSON lokal langsung diteruskan ke mapping komponen dan canvas, tanpa audit AI kedua dan tanpa cabang blokir karena masih kurang. Laporan diberi status `repaired_unverified` dan `postRepairAudit: "skipped"`, bukan `passed`. Catatan kebutuhan, status, serta ID bukti tetap berasal dari audit rancangan awal dan perlu ditinjau pada hasil perbaikan. Hasil yang langsung lolos audit awal tetap berstatus `passed`. Generasi baru mengosongkan canvas lama agar tidak tertukar dengan hasil dokumen baru.

Validasi menambah panggilan ke provider/model yang dipakai untuk ekstraksi: satu per bagian teks (maksimal 6.000 karakter pada Groq, 12.000 pada OpenRouter, dengan overlap 400), serta maksimal satu permintaan perbaikan terarah bila diperlukan; tidak ada audit setelah perbaikan. Jalur Groq panjang memakai audit per bagian sumber/draft terkait agar tidak mengirim seluruh draft gabungan berulang. Model gratis tetap memakai kebijakan gratis. Maksimal 60 bagian; teks lebih panjang ditolak secara eksplisit. Kegagalan provider tidak dianggap sebagai kelulusan. Prompt manual belum diaudit ulang terhadap dokumen asli dan tidak diberi laporan kelulusan dokumen.

**Batas pemeriksaan:** model AI dapat melewatkan atau salah menafsirkan kebutuhan. Laporan mencatat pemeriksaan kebutuhan yang teridentifikasi, bukan jaminan semua aspek dokumen terambil. Gambar/scan tanpa teks tidak termasuk. Kebutuhan backend/aturan bisnis yang belum dapat direpresentasikan schema tetap ditandai kurang. Metrik cakupan pembacaan teks terpisah dari kelengkapan kebutuhan.

## UI UX Pro Max dalam aplikasi

Skill [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) dibundel di `.agents/skills/ui-ux-pro-max/` bersama instruksi, referensi, skrip, data, lisensi MIT, dan manifest sumber `UPSTREAM.json`. Skill tersedia di proyek, bukan hanya pada instalasi Codex komputer pengembang.

Engine aplikasi memakai indeks lokal **173 panduan UX dan antarmuka aplikasi** dari dataset tersebut. Saat membuat pratinjau, engine mencocokkan kebutuhan teks (termasuk istilah Indonesia), memilih maksimal empat panduan ringkas pada Groq atau sepuluh panduan pada OpenRouter untuk konteks terbatas, lalu menyertakannya pada **system prompt** ekstraksi JSON. Panduan mencakup label, formulir, navigasi, feedback, aksesibilitas, dan layout. Jika tidak ada kecocokan khusus, panduan dasar tetap digunakan dan ditandai sebagai fallback.

Integrasi aktif untuk **Groq maupun OpenRouter**, baik **unggah dokumen maupun prompt langsung**. Pencocokan panduan UI UX Pro Max berjalan lokal tanpa permintaan AI tambahan, tanpa Vision/OCR, dan tidak memerlukan Python; runtime Python hanya dipakai untuk Docling. JSON indeks telah dibundel ke kode server. Pencocokan panduan tetap berjalan pada komputer lain setelah aplikasi diunduh dan tidak membaca direktori skill global Codex.

Kebutuhan BRD, target perangkat, JSON Schema, dan token KIN tetap menjadi acuan. Katalog skill lengkap tersedia untuk pekerjaan desain, sementara engine saat ini menggunakan panduan UX/interaksi yang sesuai dengan schema canvas; katalog palette/font tidak mengganti tema KIN. Integrasi mengirim panduan, bukan menjamin kepatuhan visual setiap hasil model.

Halaman awal menampilkan **Panduan desain UI UX Pro Max aktif**. Hasil generasi menyertakan `prototype.designGuidance` berisi snapshot, checksum dataset, serta ID panduan yang dikirim. Panel hasil menampilkan jumlah panduan tersebut. Prototype lama tanpa metadata ini tetap dapat dibuka.

Untuk pemeliharaan setelah memperbarui dataset vendored, jalankan `npm run sync:ui-ux` (memerlukan Python 3), lalu build kembali. Penggunaan aplikasi normal hanya memerlukan Node.js. Penyesuaian anotasi Python 3.9 pada skrip skill dicatat di `UPSTREAM.json`.

## Struktur engine

- `src/lib/brd-parser.ts`: pemilihan Docling/parser bawaan dan ekstraksi teks PDF/DOCX/Markdown/TXT.
- `src/lib/docling-client.ts`: bridge proses Docling dengan batas waktu/output dan metadata parser.
- `src/lib/engine/text-only.ts`: pembuangan konten gambar dan pesan untuk dokumen tanpa teks.
- `src/lib/engine/brd-schema.json` dan `prompt.ts`: kontrak metadata perangkat, layout, layar, komponen, field, aksi dan contoh data berdasarkan kebutuhan tertulis.
- `src/lib/codegen-generator.ts`: pengiriman teks, validasi JSON Schema, failover model, dan ekspor TSX.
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

Hasil pemeriksaan 8 Desember 2026: 69 pengujian fungsi/integrasi, 23 pengujian browser, TypeScript, dan build produksi lulus.


## Jika generate dibatasi Groq (429)

Gratis berarti tersedia dalam kuota paket gratis akun, bukan tanpa batas token/permintaan. Generasi per bagian, audit kebutuhan, dan perbaikan memakai kuota provider; persiapan serta penggabungan berjalan lokal. Cek batas aktual di https://console.groq.com/settings/limits.

Aplikasi mencatat tahap serta model yang benar-benar dibatasi, angka Limit/Used/Requested bila tersedia, dan waktu tunggu dari `retry-after` atau pesan provider. Batas per menit, kuota harian, serta permintaan yang terlalu besar dibedakan. Pesan provider tidak diteruskan mentah agar identitas organisasi dan isi privat tidak muncul pada UI. Tidak ada klaim semua model telah dicoba hanya karena satu tahap gagal.

Groq memeriksa estimasi seluruh konteks dan jatah output sebelum fetch. Default anggaran per permintaan 6.000 token, dengan output maksimal 3.072 atau lebih kecil mengikuti ruang tersisa; ini estimasi konservatif, bukan tokenizer resmi. JSON ringkas digunakan tanpa menduplikasi schema pada pesan sistem untuk model structured output. Persiapan teks berjalan lokal tanpa ringkasan AI, hanya merapikan baris/spasi kosong; BRD di atas 2.400 karakter dibagi tanpa membuang teks. Tiap bagian dibuat menjadi JSON lalu digabung lokal; audit awal membandingkan bagian sumber dengan draft bagiannya dan ID bukti dipetakan ke hasil gabungan. Batas kuota akun dan kebutuhan output besar tetap dapat menghentikan permintaan; dokumen besar mungkin perlu dipisahkan. Teks sumber tidak dipotong diam-diam.

Untuk 429 sementara dengan waktu tunggu maksimal 60 detik pada generasi/audit awal, aplikasi menunggu sesuai provider lalu mencoba ulang satu kali. Khusus perbaikan, maksimal satu permintaan provider: tanpa retry atau perpindahan model otomatis. Jika retry generasi/audit awal masih gagal, model aktif lain pada provider yang sama dicoba sesuai kebijakan fallback gratis. Generasi dan audit awal mendukung fallback tersebut; persiapan teks tetap lokal. Error key/saldo menghentikan percobaan langsung. Kuota harian dan permintaan terlalu besar tidak dicoba ulang pada model yang sama. Ketika kuota belum pulih, tunggu sesuai pesan; untuk permintaan terlalu besar, pisahkan dokumen. Provider lain dapat dipilih manual.


## Penghematan token dan laporan pemakaian

- Persiapan lokal menghapus tahap ringkasan AI yang sebelumnya bisa diulang pada tiga model ketika output berhenti di batas 1.536 token. HTTP 200 dengan `finish_reason=length` kini menghentikan pengulangan; respons terpotong tidak dianggap hasil valid.
- Groq GPT-OSS memakai `reasoning_effort=low`; Qwen 3.8 memakai `none` sesuai dukungan provider. Menyembunyikan reasoning saja tidak dianggap penghematan komputasi. Groq menerima maksimal empat panduan UX ringkas (1.600 karakter), dengan ID panduan yang benar-benar dikirim.
- Audit tidak membuat bagian akhir hanya berisi overlap jika sumber sudah tercakup. Audit awal tetap wajib untuk upload. Setelah satu kali perbaikan, hasil JSON yang valid langsung dirender tanpa audit AI ulang; catatan awal dipertahankan dengan label belum diverifikasi ulang.
- API mengaktifkan cache sementara untuk rancangan tervalidasi schema dan pemeriksaan kebutuhan yang lolos. Identitas cache bergantung pada fingerprint API key, provider/model aktif, konfigurasi, teks, dan draft. Cache hanya berada di RAM server dan dapat dipakai ulang selama lima menit, dengan batas 16 entri/8 MB; tidak disimpan ke berkas atau dibagikan ke akun lain. Permintaan bersamaan yang identik digabung. Perubahan sumber, model, akun, atau draft memicu pemeriksaan baru. Pemeriksaan kebutuhan yang gagal tidak disimpan sebagai kelulusan.
- Hasil dan error membawa `tokenUsage`: input/output/reasoning yang dilaporkan provider, jumlah permintaan, cache hits, serta rincian per tahap. Reasoning sudah merupakan bagian output dan tidak ditambahkan lagi ke total. Respons tanpa metadata usage ditandai belum lengkap, bukan diasumsikan gratis/0 token. Laporan muncul di halaman hasil atau percobaan gagal.

Unggahan singkat yang lolos biasanya memakai satu panggilan rancangan dan satu audit. Dokumen panjang, retry kuota dan fallback pada tahap awal, serta satu perbaikan dapat menambah panggilan. Untuk satu bagian audit tanpa retry/fallback/cache: dua panggilan bila lolos langsung, tiga bila perlu perbaikan. Skema JSON lokal tetap wajib. Jika belum ada draft valid, kegagalan generasi dilaporkan. Jika draft sudah tersedia, kegagalan audit/perbaikan menghasilkan pratinjau sementara yang diberi catatan, bukan klaim lolos pemeriksaan. Pengujian cache pada dokumen identik membuktikan pengulangan tidak mengirim panggilan baru untuk tahap yang sama dan masih valid. Tidak ada persentase penghematan tetap yang dijanjikan untuk semua BRD.


## BRD panjang dan batas 413

413 menandakan konteks satu permintaan terlalu besar. Menunggu saja tidak mengecilkan payload yang sama. Alur Groq kini: pecah sumber → susun JSON per bagian → gabung lokal → audit sumber/draft per bagian → opsional satu patch perbaikan terarah → mapping komponen. Semua sumber tetap disertakan, tanpa ringkasan AI. Potongan ditentukan pada batas baris bila memungkinkan; UTF-16 tidak diputus di tengah pasangan surrogate. Maksimal 64 bagian awal, dengan pembelahan adaptif terbatas jika provider tetap menolak atau output terpotong.

Setiap permintaan memperhitungkan instruksi, schema, teks/konteks, dan cadangan output. Default `GROQ_REQUEST_TOKEN_BUDGET=6000` dan `GROQ_TPM_BUDGET=8000` bisa disesuaikan pada `.env.local` mengikuti Limits akun. Estimasi memakai ukuran UTF-8 dengan margin; nilai sebenarnya tetap dari provider. Scheduler per key/model mengirim bergiliran dan menunggu jendela 60 detik jika reservasi baru melebihi anggaran menit. Cadangan diperbarui ketika usage aktual tersedia. Penggunaan dari aplikasi lain dan batas harian tetap dapat menyebabkan penolakan; ini pengaturan beban, bukan cara melewati kuota.

Perbaikan tidak membuat ulang seluruh proyek: satu permintaan hanya menerima metadata, indeks layar ringkas, serta catatan/kutipan yang muat dalam anggaran; patch digabung lokal dengan draft awal. Seluruh catatan audit tetap disimpan. Bila hanya sebagian catatan masuk konteks perbaikan, jumlahnya ditampilkan dan tidak diklaim seluruhnya selesai. Tidak ada audit AI kedua.

Jika bagian generasi berikutnya terhambat, bagian yang berhasil tetap menjadi **pratinjau sementara** dengan jumlah karakter/cakupan yang benar. `audit_incomplete` dan `repair_failed` membedakan pemeriksaan belum selesai dari hasil lolos. Audit per bagian tidak menjamin integrasi antarbagian sempurna; navigasi dan konflik tetap perlu ditinjau. Total token dokumen panjang bisa melampaui 8.000 **secara kumulatif**, karena diproses selama beberapa menit. Proses dapat lebih lama; dokumen sangat besar sebaiknya dipisah per modul, terutama pada hosting dengan batas durasi request.

Tes otomatis menonaktifkan jeda nyata melalui `tests/setup.mjs`; scheduler diuji dengan jam tiruan. Tidak ada inference provider dalam suite tes. Penggunaan aplikasi normal tetap mengaktifkan pacing.


Pada mode streaming, event `preview` mengirim draft schema-valid setiap selesai satu bagian generasi. Canvas sementara tampil ketika bagian lain/audit masih berjalan, lalu diganti hasil final. Judul dan laporan menandai status sementara, serta token yang sudah dilaporkan provider ditampilkan. Tidak ada panggilan AI tambahan untuk menampilkan preview ini.


## Mengapa progres terlihat diam saat output sudah muncul?

Output awal merupakan pratinjau sementara. Bagian lain, audit awal, dan opsional satu perbaikan masih dapat menunggu jatah token per menit. Jeda hingga 60 detik berlaku untuk satu permintaan, sehingga seluruh dokumen dapat membutuhkan beberapa kali jeda. Waktu menunggu tidak memakai token AI.

Persentase kini mengikuti event pekerjaan, tanpa kenaikan otomatis ke 70%. Generasi dan audit per bagian memiliki bobot tahap yang berbeda; jumlah bagian selesai ditampilkan terpisah. Hitung mundur menunjukkan perkiraan jeda sampai permintaan berikutnya, kemudian berubah menjadi menunggu respons AI. Angka tetap selama satu bagian belum selesai dan 100% hanya ditampilkan saat payload akhir diterima.


## Timeout dan proses yang terhenti

Setiap panggilan AI dibatasi 60 detik, termasuk pembacaan body respons. Jika timeout, request upstream dibatalkan dan tidak dicoba ulang otomatis ke model lain. API mengembalikan status 504 bila belum ada rancangan; bila rancangan valid sudah tersedia, kegagalan tahap lanjutan menjadi hasil parsial dengan catatan yang sesuai. Usage yang tidak dilaporkan provider tetap berstatus belum diketahui.

Browser membatasi waktu tanpa pembaruan selama 90 detik, termasuk saat menunggu header respons. Event jeda kuota mendapat toleransi sampai estimasi jeda ditambah 30 detik (maksimal toleransi 150 detik). Batas ini berlaku untuk waktu diam, bukan total durasi BRD. Event akhir `done` atau `error` langsung mengakhiri loading tanpa menunggu koneksi ditutup. Stream yang terputus tanpa hasil akhir juga mengakhiri loading dan mempertahankan snapshot terakhir.

Tombol **Hentikan proses** membatalkan request browser. Sinyal pembatalan diteruskan ke generasi server dan provider; antrean memeriksa sinyal sebelum mengirim permintaan berikutnya. Tombol input/generate kembali aktif saat proses berakhir atau dihentikan. Pratinjau yang telah diterima tetap tersedia dan tidak diklaim lengkap. Tidak ada retry otomatis setelah timeout; pengguna dapat mencoba kembali secara manual.


Hasil analisis tersedia sebagai accordion di kolom pratinjau, tepat setelah panel progres ketika generasi masih berjalan. Accordion tertutup saat hasil pertama muncul dan pada generasi baru; pengguna dapat membukanya dengan klik, Enter, atau Space. Rincian model, token, validasi dan catatan dokumen tetap diperbarui selama streaming, dan pilihan buka/tutup dipertahankan saat hasil sementara diganti hasil akhir.


Semua card memakai aturan permukaan bersama: bingkai solid 1px berwarna #C4C4C4, radius 12px, dan tanpa shadow. Aturan ini mencakup panel editor, accordion, laporan, tabel, pengaturan, dialog, dan card hasil pratinjau. Bingkai simulasi ponsel memakai garis yang sama dengan radius perangkat 32px. Warna status dan indikator fokus keyboard tetap tersedia.


Panel progres menampilkan jumlah bagian pada judul `Proses: X dari Y bagian selesai`, tombol merah **Hentikan proses**, waktu berjalan, dan pesan singkat `Jeda kuota: N detik` ketika diperlukan. Deskripsi judul, penjelasan berulang, dan log aktivitas tidak ditampilkan pada panel; step dan progress bar tetap tersedia. Pesan kegagalan serta status pratinjau terakhir hanya ditampilkan saat proses terhenti.


Tampilan awal memakai card Mulai desain di kiri dan empty state di kanan tanpa accordion. Selama pratinjau mobile, panel tetap terlihat di samping. Setelah pratinjau memakai target desktop (otomatis atau pilihan Desktop), panel berubah menjadi accordion horizontal di atas proses. Menutupnya mempertahankan file, draft, dan pilihan model. Beralih ke Mobile mengembalikan panel biasa; setiap masuk ke mode Desktop, panel dimulai tertutup. Panel yang dibuka manual tetap terbuka selama pembaruan hasil pada mode yang sama.


Empty state, progres, hasil analisis, toolbar, canvas, kode, dan pesan kegagalan berada dalam satu card ruang pratinjau yang sama. Background, border #C4C4C4 1px, radius, dan padding pembungkus tetap konsisten ketika isi berubah dari tampilan awal ke hasil generasi.

Pada pratinjau Desktop, isi accordion Panel desain dibagi menjadi dua card sejajar: Mulai desain di kiri dan Parameter Pembacaan Dokumen di kanan. Form tidak bercampur dengan metrik; pada layar sempit kedua card ditumpuk. Bila metrik belum tersedia, card parameter menampilkan keterangan tanpa mengarang cakupan pembacaan.

Card Mulai desain memakai markup, susunan satu kolom, dan padding yang sama di kedua mode pratinjau. Lebar card dalam accordion Desktop mengikuti lebar sidebar pratinjau Mobile pada ukuran jendela yang sama; tinggi mengikuti isi bersama sehingga tidak ada pemotongan form. Card parameter memakai ruang tersisa di kanan.

Panel desain tertutup secara default setiap kali masuk ke pratinjau Desktop, termasuk target Desktop otomatis. Header accordion tetap tersedia untuk membukanya. Tampilan awal dan pratinjau Mobile tetap menampilkan form biasa.

### Pemeriksaan deployment PDF

Jalankan `npm run build` lalu `npm run test:pdf-deployment` sebelum deployment. Pemeriksaan menyalin hanya file hasil tracing route ke folder terisolasi, membaca PDF teks buatan, dan menolak PDF kosong tanpa memanggil provider AI. Worker PDF.js, CMaps, font standar, WASM, dan dependensi native canvas disertakan secara eksplisit untuk route `/api/parse-brd`; seluruh pembacaan tetap teks saja.
