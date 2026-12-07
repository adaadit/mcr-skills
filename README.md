# mcr-skills

Skill untuk Marketers Control Room (MCR). Semua tugas berjalan di mesin GitHub Actions (runner), dengan model dan program terbuka.

- Tidak ada API, kunci, atau langganan AI yang dipakai.
- Kalau repo ini **publik**, menit GitHub Actions di runner standar gratis tanpa batas menurut kebijakan GitHub saat ini.
- Kalau repo **privat**, ada kuota menit gratis bulanan.

| Bagian | Alat terbuka | Lisensi |
|---|---|---|
| AI yang melihat gambar dan menulis | llama.cpp + Qwen2.5-VL-3B-Instruct (GGUF Q4) | MIT dan Apache 2.0 |
| Transkrip suara | faster-whisper (`small`) | MIT |
| Statistik suara, potongan gambar, gerak kamera, subtitle, musik | ffmpeg | LGPL/GPL |
| Suara ucapan bahasa Indonesia | Piper (`id_ID-news_tts-medium`), cadangan espeak-ng | MIT (lisensi data suara: lihat Batasan) |
| Membuat gambar | `stabilityai/sd-turbo` di CPU | Stability AI Community License |
| Mengambil video dari link TikTok, Instagram, YouTube | yt-dlp | Unlicense |

## Skill

| Skill | Dipakai di MCR | Isi |
|---|---|---|
| `skills/bedah.mjs` | Bedah Konten, Model AI **Repo GitHub** | Menonton video lengkap lewat 8 potongan gambar, transkrip, dan statistik suara, lalu mengisi kolom bedah. |
| `skills/build.mjs` | AI Studio › Hasil › **Build video di repo** | Video bersuara dari scene proyek: klip atau foto dengan gerak kamera, suara MCR atau Piper, subtitle, teks layar, dan musik yang mengecil saat ada ucapan. |
| `skills/latar.mjs` | Kreatif Lab › Gambar, **Dibuat oleh: Repo GitHub** | Teks saran iklan dan latar (sd-turbo) untuk iklan gambar. Posisi dari templat per rasio, warna teks mengikuti latar. |
| `skills/suara.mjs` | Tugas `suara` (cadangan; Bedah Konten sudah memuat analisis suara) | Transkrip dengan waktu, statistik suara, dan penilaian nada, emosi, musik, kejelasan, serta saran. |
| `skills/analisa.mjs` | Tugas `analisa` (cadangan) | Analisis bebas gambar, video, dan suara dengan satu pertanyaan. |
| `skills/gambar.mjs` | Tugas `gambar` (dipakai juga oleh `latar`) | Gambar dari teks (bahasa Indonesia diterjemahkan dulu di runner) atau gambar acuan (img2img), lalu diperbesar ke 1080 px. |

## Cara memasang

1. Di MCR, buka **Koneksi API › GitHub (repo skill)** dan tambah koneksi:
   - **Token:** fine-grained personal access token untuk repo ini saja, dengan izin Actions, Contents, Workflows, dan Secrets: Read and write.
   - **Repo:** `nama-akun/mcr-skills`
   - **Perintah build video:** `bash scripts/setup.sh && node skills/build.mjs`
2. Tekan **Simpan koneksi**, lalu **Pasang workflow ke repo**. MCR akan menulis `.github/workflows/mcr-build.yml` dan `.github/workflows/mcr-task.yml`.
3. Tekan **Tes koneksi**.

## Pengaturan opsional

Atur di Settings › Secrets and variables › Actions › **Variables**:

| Variabel | Bawaan | Fungsi |
|---|---|---|
| `LLM_REPO`, `LLM_FILE`, `LLM_MMPROJ` | `ggml-org/Qwen2.5-VL-3B-Instruct-GGUF`, Q4_K_M, mmproj Q8_0 | Model AI GGUF dari Hugging Face |
| `WHISPER_MODEL` | `small` | `base` lebih cepat, `medium` lebih akurat tapi lebih lambat |
| `IMAGE_MODEL` | `stabilityai/sd-turbo` | Model gambar yang bisa berjalan di CPU |
| `PIPER_VOICE` | `id_ID-news_tts-medium` | Suara Piper |

## Batasan

- **Lebih lambat dan kurang tajam dari AI berbayar.** Model kecil berjalan di CPU runner, jadi satu bedah sekitar 2 sampai 5 menit di repo publik (4 CPU), dan analisisnya tidak setajam model besar. Hasilnya tetap bisa diubah tim di MCR.
- **Run pertama lebih lama** karena model diunduh (sekitar 3 GB), setelah itu disimpan di cache Actions.
- **AI tidak mendengar suara langsung.** Ucapan dibaca lewat transkrip Whisper dan statistik ffmpeg, jadi jenis musik hanya diperkirakan.
- **Repo publik:** kode dan log run bisa dilihat siapa saja. Log tidak memuat transkrip, isi bedah, atau token MCR, karena token disembunyikan.
- **Lisensi:**
  - sd-turbo gratis untuk usaha dengan pendapatan di bawah US$1 juta per tahun.
  - Lisensi data suara Piper Indonesia mengikuti datasetnya. Cek `MODEL_CARD` sebelum dipakai untuk iklan komersial.

## Kontrak dengan MCR

- **Tugas (`mcr-task.yml`):**
  1. `node skills/task.mjs` mengambil data dengan `POST $MCR_API {action:"payload", job, token}`.
  2. Hasil diunggah lewat `action:"upload"` ke link PUT bertanda tangan.
  3. Selesai dilaporkan dengan `action:"done"` berisi `{ok, result | err}`.
- **Build video (`mcr-build.yml`):** data proyek ada di `$MCR_PAYLOAD`, dan MP4 ditulis ke `$MCR_OUTPUT` (maks 100 MB).
- File workflow di repo ini harus sama persis dengan templat yang dipasang MCR (`taskYaml()` dan `workflowYaml()` di `supabase/functions/api-keys/index.ts` repo MCR).

Cara kerja MCR secara keseluruhan (mesin AI, Komputer saya, Bedah Konten, dan peran repo ini) ada di `docs/CARA-KERJA.md` di repo `adaadit/marketers-control-room`.
