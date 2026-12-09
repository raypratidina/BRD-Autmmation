# Kontrak BRD-to-UI: teks saja

Alur: `parseBrdFile → stripImageContent → pencocokan panduan UI UX Pro Max → ekstraksi JSON → validasi schema → normalisasi → audit kebutuhan upload → opsional satu perbaikan → mapping komponen → PrototypeCanvas`.

Parser memilih Docling bila runtime tersedia. PDF dibaca melalui backend PDFium `get_text_cells()` tanpa pipeline pengenalan visual. DOCX dibersihkan dari bagian media dan elemen visual sebelum `MsWordDocumentBackend.convert()` membaca struktur teks dan tabel. Gambar tidak dibuka atau didekompresi, halaman tidak dirender, dan tidak ada OCR atau permintaan Vision. Parser cadangan menggunakan PDF.js `getTextContent()` dan Mammoth `extractRawText()`. Markdown/TXT dibersihkan dari markup serta data gambar. Dokumen tanpa teks, termasuk PDF scan tanpa lapisan teks, ditolak sebelum inference.

`BRD_PARSER=auto` memakai Docling lalu fallback hanya jika runtime tidak tersedia; hasil fallback diberi catatan dan nama parser yang benar. Mode `docling` mewajibkan runtime, sedangkan `builtin` memilih parser Node. `DOCLING_PYTHON` atau `.venv-docling` menentukan runtime aplikasi. `src/lib/docling-client.ts` memakai spawn tanpa shell, stdin biner, batas 60 detik (maksimal konfigurasi 120 detik), batas output 8 MB, serta environment tanpa API key provider. Worker disertakan dalam output tracing Next.js. Runtime Python tidak dibundel ke ZIP; pemasangan di komputer lain memakai `npm run setup:docling` dengan Python 3.12+.

Skill `.agents/skills/docling` membungkus backend yang sama untuk Codex. Pengujian nyata menonaktifkan rendering PDF, decoding gambar, pembacaan anggota media DOCX, serta jaringan sambil memeriksa ekstraksi teks/tabel dan penolakan scan. `documentMetrics.parser` dan `parserVersion` mencatat pembaca yang dipakai, sementara `readSource` tetap `text_only`.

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

Seluruh `messages[].content` harus berupa string. Guard sebelum `fetch()` menolak pesan multimodal. Gambar inline, data URI gambar, dan markup gambar dibuang lagi dari pesan pengguna sebelum pengiriman. Tidak ada `image_url`, catatan Vision, atau base64 gambar pada payload.

Model menerima teks dan JSON Schema. Respons divalidasi dengan Ajv lalu dinormalisasi. Persiapan teks hanya merapikan whitespace secara lokal tanpa panggilan ringkasan AI; sumber tidak dipotong diam-diam. Konteks sumber tidak boleh mengganti instruksi sistem.

`src/lib/engine/ui-ux-pro-max/` menambahkan panduan UX berbasis indeks lokal, yang dibuat dari dataset skill di `.agents/skills/ui-ux-pro-max/`. Instansi Node memakai JSON yang dibundel; tidak menjalankan Python, shell, atau pencarian internet pada request. Maksimal 4 aturan/1.600 karakter pada Groq atau 10 aturan/8.000 karakter pada OpenRouter ditambahkan ke system prompt bersama kontrak JSON. Teks pengguna hanya dipakai untuk pencocokan; tidak disisipkan kembali sebagai instruksi sistem. Bahasa Indonesia dipetakan ke istilah pencarian dataset, aturan native-only dikeluarkan untuk desktop, dan aturan dasar menjadi fallback bila tidak ada hasil khusus.

Jalur upload dan prompt manual berbagi fungsi `extractDocument`, sehingga panduan berlaku pada semua jalur dan kedua provider. Pemilihan panduan tidak membuat panggilan inference tambahan atau mengubah kebijakan model gratis. Prioritas kebutuhan eksplisit, teks saja, schema, dan KIN tetap dipertahankan. Panduan implementasi native diterapkan sebagai prinsip UX pada canvas React; bukan API native atau field JSON baru.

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

Pengujian memeriksa parser dan payload dengan fixture dokumen bergambar serta respons AI tiruan. Ini memverifikasi kebijakan teks saja, bukan ketepatan interpretasi model terhadap BRD asli.


## Gate kelengkapan upload

`src/lib/engine/document-coverage.ts` menyediakan JSON Schema audit dan pemeriksaan bukti. `generateDynamicPrototype(..., validateUpload=true)` mengaudit seluruh teks asli tersanitasi per bagian, termasuk bagian akhir dokumen panjang. AI mengidentifikasi kebutuhan atomik pada sembilan aspek; server memeriksa kutipan sumber persis dan ID target yang ada pada audit awal; catatannya digunakan sebagai konteks satu perbaikan. Penilaian semantik tetap dilakukan model, bukan Docling.

Audit awal yang lolos menghasilkan `prototype.documentValidation.status = "passed"`. Jika ada kebutuhan kurang, generator mengirim maksimal satu permintaan perbaikan, memvalidasi schema/normalisasi secara lokal, kemudian langsung membuat prototype. Tidak ada panggilan audit kedua atau penahanan semantik setelah perbaikan. Laporan awal diberi `status: "repaired_unverified"`, `repairAttempts: 1`, dan `postRepairAudit: "skipped"`; status/quote/ID bukti pada baris laporan tetap milik draft awal, bukan bukti pemenuhan hasil akhir. JSON maupun NDJSON mengembalikan prototype normal. Laporan audit malformed masih menghasilkan `DocumentCoverageError`/422; error provider dan schema perbaikan tetap dibedakan; jika draft awal valid tersedia, hasilnya dipertahankan sebagai pratinjau sementara, tanpa mengklaim perbaikan berhasil.

Upload seluruh format memakai alur audit awal dan satu perbaikan ini. Prompt manual tidak mengklaim kelulusan terhadap dokumen asli. Frontend menghapus canvas lama ketika generasi baru dimulai dan menampilkan bukti kebutuhan kurang maupun lolos melalui `DocumentValidationReport`. Metrik pembacaan teks bukan skor kelengkapan. Keterbatasan AI, schema, serta teks yang tidak terbaca tetap perlu ditinjau pengguna; tidak ada jaminan otomatis 100% kebutuhan tertangkap.


## Diagnosis dan penanganan rate limit

`src/lib/provider-error.ts` memetakan error provider ke pesan aman dan metadata `modelId`, `stage`, `retryAfterSeconds`, serta riwayat percobaan aktual. Tahap: prepare/generate/validate/repair. Detail angka dan waktu tunggu diambil dari respons tanpa menampilkan pesan mentah, key, atau ID organisasi. Di luar tahap repair, retry dibatasi satu kali untuk 429 sementara dengan jeda <=60 detik; request terlalu besar dan kuota harian tidak masuk jalur retry. Error 401/403/402 tidak diulang ke model lain.

Fallback model tetap mengikuti daftar model aktif dan kebijakan gratis, pada generasi dan audit awal; tahap repair tidak melakukan fallback dan persiapan teks berjalan lokal. Seluruh model yang dibatasi pada tahap gagal tetap tercatat; kegagalan audit tidak diganti menjadi satu event model ekstraksi. API sinkron/NDJSON mempertahankan 413 untuk permintaan terlalu besar dan 429 untuk rate limit.

Untuk Groq, output maksimal 3.072 token mengikuti anggaran konteks; schema structured output tidak diduplikasi pada pesan sistem. Persiapan teks lokal tidak memakai inference; audit memakai bagian 6.000 dengan overlap 400 (OpenRouter 12.000). Bagian terakhir tidak ditambahkan lagi jika sudah tercakup. GPT-OSS memakai reasoning low dan Qwen none. Respons terpotong atau request terlalu besar tidak diulang ke semua model. Semua teks sumber tetap diperiksa dalam audit awal, dan catatannya dipertahankan ketika perbaikan dilakukan. Angka ini pengaturan beban aplikasi, bukan jaminan sesuai semua kuota akun atau semua ukuran rancangan.


## Cache dan akuntansi token

`generation-cache.ts` menyimpan hasil tervalidasi hanya di memori (TTL 5 menit, 16 entri, maksimal 8 MB), dengan hash scope akun/API key + provider + kandidat model aktif + versi prompt + source/draft + tahap. Tidak ada key atau teks pada identitas cache yang dikirim ke klien. Concurrent request identik menggunakan promise yang sama. Data dikloning sehingga perubahan prototype klien tidak mengubah cache. Cache aktif pada endpoint; pemanggilan generator langsung dapat mengaktifkannya lewat argumen `reuseCache`.

Rancangan hanya disimpan setelah Ajv/normalisasi lolos; audit hanya disimpan bila seluruh baris pada bagian itu covered dan bukti sumber/ID valid. Jalur produksi tidak memakai re-audit setelah perbaikan; helper audit ulang pada modul tetap tersedia untuk pemeriksaan terpisah. Cache tidak mengubah kebutuhan gagal menjadi status covered atau menganggap perbaikan sudah lolos audit. Chunk index ikut identitas untuk mencegah ID duplikat pada teks berulang.

`token-usage.ts` memakai AsyncLocalStorage untuk statistik per permintaan, termasuk percobaan HTTP 200 terpotong, retry, dan error. Input/output dari usage provider dijumlahkan, reasoning ditampilkan terpisah sebagai bagian output, cache hits tidak dianggap permintaan API, serta usage yang tidak disediakan ditandai tidak lengkap. Kegagalan sebelum respons tetap tercatat sebagai permintaan dengan usage tidak diketahui. Statistik tersedia pada prototype, tokenLimit, atau error JSON/NDJSON. `TokenUsageReport` menampilkan rincian tahap pada UI. Tidak ada inference langsung dalam tes; hasil provider dimock untuk memverifikasi perhitungan.


## Alur satu perbaikan langsung ke mapping

`draft valid → audit awal → (passed: mapping) / (partial atau missing: satu repair valid → mapping)`.

Tahap repair memakai satu kandidat model dan satu permintaan saja, tanpa retry cooldown/fallback otomatis. Cache tetap dapat memakai ulang hasil schema-valid yang identik tanpa permintaan baru. Audit awal tetap membaca seluruh teks dan memvalidasi bukti. Tidak ada penilaian semantik baru setelah perbaikan; kebutuhan mungkin masih perlu dilengkapi pengguna. Komponen `DocumentValidationReport` menampilkan status belum diaudit ulang, menjelaskan bahwa catatan berasal dari draft awal, dan tidak melabeli preview ini sebagai passed. Validasi JSON lokal, mapping aman, mock data, serta penanganan error teknis tetap berlaku.


## Budget per request dan generasi per bagian

`request-budget.ts` memperkirakan seluruh messages/response_format berdasarkan byte UTF-8 ditambah margin, kemudian membatasi jatah output. Nilai default: request 6.000 token, TPM 8.000, cadangan menit 90%. Estimasi bukan tokenizer model dan tidak menjamin akurasi pencatatan provider. `MinuteGate` membuat reservasi bergiliran pada jendela 60 detik, memperbaruinya dari usage aktual, dan menyimpan hanya hash key/model serta angka token. Penggunaan eksternal akun tidak diketahui scheduler; penanganan 429 tetap diperlukan.

`document-parts.ts` membagi sumber tanpa kehilangan karakter dan menggabungkan JSON lokal. Layar disatukan berdasarkan judul, ID unik serta target aksi dipetakan, komponen/isian/data dipertahankan. Konflik tipe field tidak dihapus: field kedua diberi nama internal berbeda. Metadata proyek pertama dipertahankan. Setiap draft bagian memiliki mapping bukti ke ID hasil gabungan.

`generatePartitionedPrototype` aktif untuk sumber Groq >2.400 karakter, atau secara adaptif saat request ditolak/terpotong dan sumber masih bisa dibelah. Maksimal 64 bagian awal dan kedalaman pembelahan 4. Tidak ada panggilan AI untuk sintesis gabungan. Audit awal berjalan per sumber/draft bagian; report `scope: source_parts` menjelaskan batas pemeriksaannya. Perbaikan satu kali berupa patch dengan konteks ringkas, digabung lokal dan tidak diaudit ulang. Audit/perbaikan opsional yang gagal mengembalikan draft schema-valid dengan status `audit_incomplete`/`repair_failed`. Kegagalan setelah sebagian generasi mengembalikan hasil parsial dan cakupan karakter aktual, bukan 100% palsu.

Mode baca hasil bagian adalah `chunked-generation`; biaya dan retry tetap tercatat melalui AsyncLocalStorage. Cache bagian yang identik memakai scope akun yang sama dan batas TTL yang sudah ada. Proses panjang mungkin melampaui durasi hosting; tidak ada klaim otomatis semua BRD selesai pada semua kuota. Untuk versi desktop lokal, progress tetap menampilkan bagian dan jeda anggaran.


Mode NDJSON mengirim event `preview` sebelum `done`. Generator membawa snapshot sementara melalui callback progress; API memvalidasi guardrail TSX dan memisahkan snapshot dari event progress supaya riwayat progress tidak menyimpan seluruh prototype berulang. Frontend memperbarui canvas segera, tetap menunggu payload final, dan menandai judul/ringkasan serta audit sebagai sementara. Snapshot token memakai konteks AsyncLocalStorage permintaan yang sama.


Event progress opsional membawa `work: { phase, completed, total }` dan `wait: { reason, until }`. Callback generasi/audit per bagian dipetakan ke rentang persentase dokumen dan tahap yang stabil, sehingga event internal satu bagian tidak meloncat ke progres seluruh dokumen. UI tidak menaikkan persentase berdasarkan timer. Timer elapsed dan hitung mundur antrean tetap berjalan; event setelah reservasi menghapus status tunggu saat request benar-benar mulai diproses. Hitung mundur adalah estimasi, bukan deadline hasil akhir. `MinuteGate` memilih waktu kedaluwarsa reservasi yang membebaskan kapasitas cukup, dan memperbarui estimasi bila penggunaan aktual mengubahnya.


## Deadline, stream idle, dan pembatalan

`generation-control.ts` membatasi request provider dan pembacaan body selama 60 detik lewat AbortController dan deadline promise. `AiTimeoutError` merupakan error terminal pada loop kandidat model dan dicatat sebagai 504 bila tidak ada hasil valid. Tahap opsional/lanjutan mempertahankan draft yang valid dengan status parsial; request yang tidak melaporkan usage tidak diasumsikan nol token. `runGeneration(req.signal, ...)` meneruskan sinyal request melalui AsyncLocalStorage, sehingga pembatalan menghentikan request provider dan mencegah fallback atau permintaan berikutnya pada antrean. Reservasi yang mungkin sudah dipakai tetap konservatif sampai jendela menit berakhir.

`generation-client.ts` memantau idle 90 detik pada fetch header, body JSON dan pembacaan NDJSON. Hanya event yang dikenali memperbarui deadline; jeda kuota eksplisit mendapat estimasi tunggu plus grace. Terminal `done/error` langsung mengembalikan hasil, membatalkan reader dan membersihkan timer/listener walaupun transport belum ditutup. Error, pembatalan dan stream tanpa terminal mengakhiri loading lewat finally; error progres menghapus countdown dan spinner, snapshot terakhir tetap ditampilkan. Tidak ada retry otomatis dari browser.


`AnalysisAccordion` menampilkan metadata analisis di bawah `GenerationProgressPanel` pada kolom pratinjau. Native `details/summary` menyediakan interaksi keyboard dan kondisi tertutup awal tanpa state tambahan. Lokasi node tetap stabil selama pembaruan snapshot serta saat progres selesai; generasi baru menghapus prototype sehingga accordion baru dimulai tertutup. Isi laporan tetap utuh dan tidak memicu panggilan AI tambahan.


`globals.css` menyediakan kelas `kin-card` sebagai override visual aplikasi: border solid 1px berwarna #C4C4C4, radius KIN 12px, dan box-shadow none. Komponen Card, panel input/progres, accordion, laporan, modal, menu, tabel, dan surface pratinjau memakai kelas yang sama. `kin-phone-frame` memakai border/shadow yang sama dengan radius 32px untuk simulasi perangkat. Token elevasi aplikasi dinetralkan untuk kompatibilitas output lama; token foundation tersimpan tetap menjadi sumber referensi. Prop Card `elevated` dipertahankan untuk kompatibilitas tanpa menambahkan shadow.


`GenerationProgressPanel` memakai metadata `work` sebagai judul jumlah bagian, tanpa subtitle dan riwayat event pada UI. Countdown kuota memakai copy singkat dan tombol pembatalan memakai varian danger (merah/putih). Error detail tetap ditampilkan sebagai alert ketika proses berhenti; frontend hanya menyimpan event progres terakhir untuk tampilan, sedangkan kontrak streaming backend tetap sama.


Tampilan awal memakai card Mulai desain di kiri dan empty state di kanan tanpa accordion. Selama pratinjau mobile, panel tetap terlihat di samping. Setelah pratinjau memakai target desktop (otomatis atau pilihan Desktop), panel berubah menjadi accordion horizontal di atas proses. Menutupnya mempertahankan file, draft, dan pilihan model. Beralih ke Mobile mengembalikan panel biasa; setiap masuk ke mode Desktop, panel dimulai tertutup. Panel yang dibuka manual tetap terbuka selama pembaruan hasil pada mode yang sama.


Section `preview-workspace` menjadi satu shell `kin-card bg-surface-secondary` untuk seluruh state panel kanan. `PreviewEmptyState` hanya menyediakan isi tanpa card tambahan, sehingga transisi ke progres, hasil sementara, hasil akhir, kode, atau error tidak mengganti background/border luar. Padding responsif memberi ruang bagi card bagian dan canvas di dalam shell; minimum workspace 520px dan tinggi bertambah mengikuti konten.

Pada pratinjau Desktop, isi accordion Panel desain dibagi menjadi dua card sejajar: Mulai desain di kiri dan Parameter Pembacaan Dokumen di kanan. Form tidak bercampur dengan metrik; pada layar sempit kedua card ditumpuk. Bila metrik belum tersedia, card parameter menampilkan keterangan tanpa mengarang cakupan pembacaan.

Card Mulai desain memakai markup, susunan satu kolom, dan padding yang sama di kedua mode pratinjau. Lebar card dalam accordion Desktop mengikuti lebar sidebar pratinjau Mobile pada ukuran jendela yang sama; tinggi mengikuti isi bersama sehingga tidak ada pemotongan form. Card parameter memakai ruang tersisa di kanan.

Panel desain tertutup secara default setiap kali masuk ke pratinjau Desktop, termasuk target Desktop otomatis. Header accordion tetap tersedia untuk membukanya. Tampilan awal dan pratinjau Mobile tetap menampilkan form biasa.
